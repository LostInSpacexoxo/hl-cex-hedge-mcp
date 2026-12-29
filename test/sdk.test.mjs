import { events, fakeKeys } from "./mock.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { exchanges, compare } from "../dist/math.js";
import { hyperliquid, central } from "../dist/markets.js";
import { ticket } from "../dist/orders.js";
const channels = {
  bybit: "bybitapinode",
  okx: "159881cb7207BCDE",
  bitget: "hbnni",
  gateio: "gateapinode",
  kucoin: "NODESDKFUTURES",
  kraken: "AA56 N84G TOOP ELJQ",
};
const hl = await hyperliquid("ETH");
fakeKeys();
for (const venue of exchanges)
  for (const kind of ["perp", "spot"]) {
    test(
      venue +
        " " +
        kind +
        " keyless book, grid, funding and signed attribution",
      async () => {
        events.length = 0;
        const cex = await central(venue, "ETH", kind);
        const p = compare(hl, cex, {
          baseSize: 0.42349,
          hours: 24,
          hlSide: "sell",
          hlFeeBps: 4.5,
          cexFeeBps: 6,
        });
        assert.equal(p.commonLot, "0.01");
        assert.equal(p.baseSize, "0.42");
        assert.equal(
          p.legs[1].intervalHours,
          kind === "spot"
            ? null
            : venue === "kraken"
              ? 1
              : venue === "binance"
                ? 4
                : 8,
        );
        assert.equal(p.legs[1].fundingRate, kind === "spot" ? 0 : 0.0004);
        assert.ok(events.every((e) => e.method === "GET" && !e.authenticated));
        const order = ticket(p.legs[1]);
        const { id } = await order.submit();
        assert.equal(String(id), "123");
        const event = events.at(-1);
        assert.equal(event.signed, true, event.route);
        if (venue === "binance")
          assert.equal(
            event.prefix,
            kind === "spot" ? "x-C5MUFJUJ" : "x-AmC1cKnh",
          );
        else
          assert.equal(
            event.channel,
            kind === "spot" && venue === "kucoin" ? "NODESDK" : channels[venue],
          );
        const result = await order.status(String(id));
        assert.equal(result.state, "open");
        assert.equal(Number(result.filled) * Number(p.legs[1].unitBase), 0.2);
        await order.cancel(String(id));
        assert.ok(
          events.at(-1).method === "DELETE" ||
            events.at(-1).route.toLowerCase().includes("cancel"),
        );
      },
    );
  }
test("Hyperliquid signs the order and retains the SDK referral and builder", async () => {
  events.length = 0;
  await ticket({
    venue: "hyperliquid",
    symbol: "ETH",
    side: "sell",
    quantity: "0.42",
    limit: "100.8",
  }).submit();
  assert.ok(events.some((e) => e.referral === "SIEBLY" && e.signed));
  assert.ok(
    events.some((e) => e.builder?.f === 100 && e.builder.b && e.signed),
  );
});

test("Gate futures preserves fractional depth, order sizes and broker attribution", async () => {
  events.length = 0;
  const m = await central("gateio", "SOL", "perp");
  assert.equal(m.lot.toFixed(), "0.001");
  assert.equal(m.asks[0].size.toFixed(), "0.005");
  assert.equal(m.bids[0].size.toFixed(), "0.002");
  const order = ticket({
    venue: "gateio",
    symbol: "SOL_USDT",
    kind: "perp",
    side: "sell",
    quantity: "42.1",
    limit: "99.8",
  });
  const { id } = await order.submit();
  assert.equal(String(id), "456");
  const submitted = events.at(-1);
  assert.equal(submitted.size, -42.1);
  assert.equal(submitted.signed, true);
  const status = await order.status(String(id));
  assert.equal(status.state, "closed");
  assert.equal(Number(status.filled), 41.8);
  await order.cancel(String(id));
  assert.equal(events.length, 5);
  for (const e of events) {
    assert.equal(e.decimal, "1", String(e.route));
    assert.equal(e.gateChannel, "gateapinode", String(e.route));
  }
});
