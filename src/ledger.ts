import { randomUUID } from "node:crypto";
import { Decimal as D } from "decimal.js";
import { check, decimal, type Plan } from "./math.js";
import { ticket, type Ticket, type Update } from "./orders.js";

type Leg = Plan["legs"][number];
export function enforceCaps(plan: Plan) {
  check(
    plan.legs.length === 2 && decimal(plan.grossUsd).lte(100),
    "Two orders and $100 gross maximum",
  );
}
class Tracked {
  private id?: string;
  private state: Update["state"] = "unknown";
  private filled = new D(0);
  private readonly order: Ticket;
  constructor(
    private readonly leg: Leg,
    create: (l: Leg) => Ticket,
  ) {
    this.order = create(leg);
  }
  get unsettled() {
    return this.state === "unknown" || this.state === "open";
  }
  private apply(next: Update) {
    if (next.filled !== undefined) {
      const n = decimal(next.filled, false);
      check(n.gte(this.filled) && n.lte(this.leg.quantity));
      this.filled = n;
    } else check(next.state === "unknown" || next.state === "open");
    this.state = next.state;
  }
  prepare() {
    return this.order.prepare?.();
  }
  async submit() {
    try {
      const { id, update } = await this.order.submit();
      if (
        (typeof id === "string" && /^[\w-]{1,128}$/.test(id)) ||
        (typeof id === "number" && Number.isSafeInteger(id) && id > 0)
      )
        this.id = String(id);
      if (update) this.apply(update);
    } catch {
      this.state = "unknown";
    }
  }
  async refresh() {
    if (this.id && this.unsettled) {
      try {
        this.apply(await this.order.status(this.id));
      } catch {
        this.state = "unknown";
      }
    }
  }
  async cancel() {
    if (this.id && this.unsettled) {
      try {
        await this.order.cancel(this.id);
      } catch {
        this.state = "unknown";
      }
      // A successful cancel acknowledgement alone cannot establish final fills.
      await this.refresh();
    }
  }
  snapshot() {
    const { venue, symbol, side, unitBase } = this.leg;
    return {
      venue,
      symbol,
      side,
      orderId: this.id,
      state: this.state,
      confirmedBase: this.filled.mul(unitBase).toFixed(),
    };
  }
}

class Hedge {
  readonly hedgeId = randomUUID();
  private busy = false;
  private readonly orders: Tracked[];
  constructor(
    private plan: Plan,
    create: (l: Leg) => Ticket,
  ) {
    this.orders = plan.legs.map((leg) => new Tracked(leg, create));
  }
  get unsettled() {
    return this.busy || this.orders.some((x) => x.unsettled);
  }
  async prepare() {
    await Promise.all(this.orders.map((o) => o.prepare()));
  }
  async run(action: "execute" | "status" | "cancel") {
    check(!this.busy, "Hedge reconciliation in progress");
    this.busy = true;
    try {
      if (action === "execute")
        await Promise.all(this.orders.map((o) => o.submit()));
      await Promise.all(this.orders.map((o) => o.refresh()));
      if (action !== "status")
        await Promise.all(this.orders.map((o) => o.cancel()));
      return this.report();
    } finally {
      this.busy = false;
    }
  }
  report() {
    const orders = this.orders.map((o) => o.snapshot());
    const residual = orders.reduce(
      (sum, o) =>
        sum.plus(new D(o.confirmedBase).mul(o.side === "buy" ? 1 : -1)),
      new D(0),
    );
    const unresolved = this.orders.some((x) => x.unsettled);
    return {
      hedgeId: this.hedgeId,
      baseSize: this.plan.baseSize,
      grossUsd: this.plan.grossUsd,
      orders,
      confirmedNetBase: residual.toFixed(),
      residualBase: unresolved ? null : residual.toFixed(),
      needsReview:
        unresolved ||
        !residual.isZero() ||
        orders.some((o) => o.confirmedBase !== this.plan.baseSize),
    };
  }
}
export class Ledger {
  private records = new Map<string, Hedge>();
  constructor(private readonly create: (l: Leg) => Ticket = ticket) {}
  private placing = false;
  async execute(quote: () => Promise<Plan>) {
    // No await before the reservation. All HTTP transports share this ledger.
    check(
      !this.placing &&
        !Array.from(this.records.values()).some((h) => h.unsettled),
      "Execution pending or unknown. Reconcile before another submission.",
    );
    this.placing = true;
    try {
      const start = Date.now();
      const plan = await quote();
      enforceCaps(plan);
      const h = new Hedge(plan, this.create);
      await h.prepare();
      check(Date.now() - start < 10000, "Quote expired");
      this.records.set(h.hedgeId, h);
      if (this.records.size > 500)
        this.records.delete(this.records.keys().next().value!);
      return await h.run("execute");
    } finally {
      this.placing = false;
    }
  }
  async lookup(id: string, action: "status" | "cancel" | "preview") {
    const h = this.records.get(id);
    check(h, "Unknown hedge ID");
    return action === "preview" ? h.report() : h.run(action);
  }
}
