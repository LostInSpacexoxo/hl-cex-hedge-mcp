import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { check, compare, exchanges, Guard, type Plan } from "./math.js";
import { hyperliquid, central } from "./markets.js";
import { enforceCaps, Ledger } from "./ledger.js";

export const disclosure =
  "Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill.";
const writeInfo =
  "Dry-run by default. Live requires --live, dryRun:false, confirmLive:true and environment credentials. " +
  disclosure;
const consent = {
  dryRun: z.boolean().default(true),
  confirmLive: z.boolean().default(false),
};
const fee = z.number().min(0).max(1000);
const model = {
  coin: z
    .string()
    .regex(/^[A-Z][A-Z0-9]{0,14}$/)
    .describe("Base coin, e.g. BTC"),
  baseSize: z
    .number()
    .positive()
    .max(1e9)
    .describe("Requested base units per leg, rounded down"),
  hours: z.number().positive().max(8760).default(24),
  hlFeeBps: fee.default(4.5),
  cexFeeBps: fee
    .optional()
    .describe("Taker bps per trade, default 6 perp or 10 spot"),
};
const pair = z.strictObject({
  ...model,
  exchange: z.enum(exchanges),
  kind: z.enum(["perp", "spot"]).default("perp"),
  hlSide: z.enum(["sell", "buy"]).default("sell"),
});
const scan = z.strictObject({
  ...model,
  exchanges: z
    .array(z.enum(exchanges))
    .min(1)
    .max(7)
    .default([...exchanges]),
  kind: z.enum(["perp", "spot", "both"]).default("both"),
});
const byId = z.strictObject({ hedgeId: z.uuid() });
function params(p: z.infer<typeof pair>) {
  return { ...p, cexFeeBps: p.cexFeeBps ?? (p.kind === "perp" ? 6 : 10) };
}
async function quote(p: z.infer<typeof pair>) {
  const [hl, cex] = await Promise.all([
    hyperliquid(p.coin),
    central(p.exchange, p.coin, p.kind),
  ]);
  return compare(hl, cex, params(p));
}
function safe(error: unknown) {
  return error instanceof Guard
    ? error.message
    : "Venue request failed or invalid response";
}
async function rank(p: z.infer<typeof scan>) {
  const hl = await hyperliquid(p.coin);
  const opportunities: Plan[] = [],
    failures: object[] = [];
  const kinds =
    p.kind === "both" ? (["perp", "spot"] as const) : ([p.kind] as const);
  await Promise.all(
    [...new Set(p.exchanges)].flatMap((exchange) =>
      kinds.map(async (kind) => {
        try {
          const cex = await central(exchange, p.coin, kind);
          for (const hlSide of ["sell", "buy"] as const) {
            if (kind === "spot" && hlSide === "buy") continue;
            try {
              opportunities.push(
                compare(hl, cex, params({ ...p, exchange, kind, hlSide })),
              );
            } catch (error) {
              failures.push({ exchange, kind, hlSide, error: safe(error) });
            }
          }
        } catch (error) {
          failures.push({ exchange, kind, error: safe(error) });
        }
      }),
    ),
  );
  return {
    opportunities: opportunities.sort(
      (a, b) => b.netExpectedPnlUsd - a.netExpectedPnlUsd,
    ),
    failures,
  };
}
export function createServer({ live = false, ledger = new Ledger() } = {}) {
  const server = new Server(
    { name: "hl-cex-hedge-mcp", version: "0.1.0" },
    {
      capabilities: { tools: {} },
      instructions:
        disclosure +
        " Always review matched size, cost assumptions and residuals. " +
        (live ? "Live mode enabled." : "Simulation only."),
    },
  );
  const tools: Tool[] = [];
  const handlers = new Map<
    string,
    (input: unknown) => Promise<Record<string, unknown>>
  >();
  function add<T extends z.ZodObject>(
    name: string,
    description: string,
    schema: T,
    run: (p: z.output<T>) => Promise<Record<string, unknown>>,
    write = false,
  ) {
    const inputSchema = z.toJSONSchema(schema, {
      target: "draft-7",
      io: "input",
    }) as Tool["inputSchema"];
    tools.push({
      name,
      description: description + (write ? " " + writeInfo : ""),
      inputSchema,
      annotations: {
        readOnlyHint: !write,
        destructiveHint: write,
        idempotentHint: name !== "execute_hedge",
        openWorldHint: name !== "list_supported_exchanges",
      },
    });
    handlers.set(name, async (input) => {
      const parsed = schema.safeParse(input);
      if (!parsed.success)
        throw new Guard(
          "Invalid arguments. Check tool schema and omit credentials.",
        );
      return run(parsed.data);
    });
  }
  function authorized(p: { dryRun: boolean; confirmLive: boolean }) {
    if (!p.dryRun || p.confirmLive)
      check(
        live && p.confirmLive && !p.dryRun,
        "Requires --live, dryRun:false and confirmLive:true",
      );
    return !p.dryRun;
  }
  add(
    "list_supported_exchanges",
    "List markets and safety limits without network access.",
    z.strictObject({}),
    async () => ({
      hyperliquid: ["perp"],
      exchanges,
      cexMarkets: ["perp", "spot"],
      maxGrossUsd: 100,
      maxOrders: 2,
      live,
    }),
  );
  add(
    "scan_hedge_opportunities",
    "Rank funding carry after costs for both perp directions and long spot. Review failures.",
    scan,
    rank,
  );
  add(
    "calculate_hedge_breakeven",
    "Estimate funding, basis, fees and round-trip slippage. Null breakeven means nonpositive carry.",
    pair,
    quote,
  );
  add(
    "plan_hedge",
    "Simulate two matched IOC limits with a $100 combined cap.",
    pair,
    async (p) => {
      const plan = await quote(p);
      enforceCaps(plan);
      return { dryRun: true, ...plan };
    },
  );
  add(
    "execute_hedge",
    "Submit opposite IOC limits concurrently up to $100 gross. Reconcile and cancel remaining orders. Never retry unknown submissions.",
    pair.extend(consent),
    async (p) => {
      const submit = authorized(p);
      const start = Date.now();
      const plan = await quote(p);
      enforceCaps(plan);
      if (!submit) return { dryRun: true, ...plan };
      check(Date.now() - start < 10000, "Quote expired");
      return { dryRun: false, ...(await ledger.execute(plan)) };
    },
    true,
  );
  add(
    "get_hedge_status",
    "Reconcile only tracked IDs. Null residual means fills remain uncertain.",
    byId,
    (p) => ledger.lookup(p.hedgeId, "status"),
  );
  add(
    "cancel_hedge_orders",
    "Cancel only remaining tracked orders for this hedge. Filled positions remain open.",
    byId.extend(consent),
    async (p) => {
      const cancel = authorized(p);
      return {
        dryRun: !cancel,
        ...(await ledger.lookup(p.hedgeId, cancel ? "cancel" : "preview")),
      };
    },
    true,
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const handler = handlers.get(params.name);
    if (!handler) throw new McpError(ErrorCode.MethodNotFound, "Unknown tool");
    try {
      const data = await handler(params.arguments ?? {});
      return {
        structuredContent: data,
        content: [{ type: "text", text: JSON.stringify(data) }],
      };
    } catch (e) {
      return { isError: true, content: [{ type: "text", text: safe(e) }] };
    }
  });
  return server;
}
