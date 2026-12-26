import assert from "node:assert/strict";
import { test } from "node:test";
import { Ledger } from "../dist/ledger.js";
const plan = {
  grossUsd: "100",
  baseSize: "0.3",
  legs: [
    { side: "sell", unitBase: "1", quantity: "0.3" },
    { side: "buy", unitBase: "0.1", quantity: "3" },
  ],
};
test("reserve before submission, reconcile partials and cancel acknowledged IDs only", async () => {
  const actions = [];
  const ledger = new Ledger((l) => ({
    async submit() {
      actions.push(l.side);
      return { id: l.side };
    },
    async status(id) {
      return {
        state: actions.includes("cancel") || id === "buy" ? "closed" : "open",
        filled: id === "buy" ? 3 : ".1",
      };
    },
    async cancel(id) {
      actions.push("cancel", id);
    },
  }));
  await assert.rejects(
    ledger.execute(async () => ({ ...plan, grossUsd: "100.00000000001" })),
  );
  await assert.rejects(
    ledger.execute(async () => ({
      ...plan,
      legs: [...plan.legs, ...plan.legs],
    })),
  );
  const [a, b] = await Promise.allSettled([
    ledger.execute(async () => plan),
    ledger.execute(async () => plan),
  ]);
  assert.equal(b.status, "rejected");
  assert.equal(a.value.residualBase, "0.2");
  assert.deepEqual(actions, ["sell", "buy", "cancel", "sell"]);
  await ledger.lookup(a.value.hedgeId, "cancel");
  await assert.rejects(ledger.lookup("foreign", "cancel"));
  assert.equal(actions.length, 4);
});
test("ambiguous submissions are neither retried nor treated as zero fills", async () => {
  let submits = 0,
    cancels = 0;
  const ledger = new Ledger((l) => ({
    async submit() {
      submits++;
      if (l.side === "buy") throw Error();
      return { id: 123 };
    },
    async status() {
      return { state: "closed", filled: ".2" };
    },
    async cancel() {
      cancels++;
    },
  }));
  const h = await ledger.execute(async () => plan);
  assert.equal(h.residualBase, null);
  assert.equal(h.confirmedNetBase, "-0.2");
  await ledger.lookup(h.hedgeId, "cancel");
  await assert.rejects(ledger.execute(async () => plan));
  assert.equal(submits, 2);
  assert.equal(cancels, 0);
});
test("failed preflight prevents either submission and releases reservation", async () => {
  let attempts = 0;
  const ledger = new Ledger(() => ({
    async prepare() {
      throw Error("account unavailable");
    },
    async submit() {
      attempts++;
    },
  }));
  await assert.rejects(
    ledger.execute(async () => plan),
    /account unavailable/,
  );
  await assert.rejects(
    ledger.execute(async () => plan),
    /account unavailable/,
  );
  assert.equal(attempts, 0);
});
test("unverified cancellation keeps partial fills and reserves both orders", async () => {
  const ledger = new Ledger(() => ({
    async submit() {
      return { id: 123, update: { state: "open", filled: ".1" } };
    },
    async status() {
      return { state: "closed", filled: 0 };
    },
    async cancel() {
      throw Error();
    },
  }));
  const h = await ledger.execute(async () => plan);
  assert.equal(h.residualBase, null);
  assert.equal(h.confirmedNetBase, "-0.09");
  assert.ok(h.orders.every((o) => o.state === "unknown"));
  await assert.rejects(ledger.execute(async () => plan));
});
