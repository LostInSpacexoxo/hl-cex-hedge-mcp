import { test } from "node:test";
import assert from "node:assert/strict";
import { commonLot, walk, compare, market, tickHL } from "../dist/math.js";

const book = {
  bids: [
    [99, 1],
    [98, 1],
  ],
  asks: [
    [101, 1],
    [102, 1],
  ],
};
const hl = market(
  "hyperliquid",
  "ETH",
  "perp",
  book,
  1,
  ".003",
  0.003,
  0,
  ".001",
  1,
);
const cex = market(
  "binance",
  "ETHUSDT",
  "perp",
  book,
  1,
  ".002",
  0.002,
  0,
  ".004",
  8,
);
test("lot intersection and significant digits", () => {
  assert.equal(commonLot(hl.lot, cex.lot).toString(), "0.006");
  assert.equal(tickHL(123456, 5), 1);
  assert.equal(tickHL(123.45, 3), 0.01);
  assert.equal(tickHL(0.12345, 3), 0.001);
});
test("VWAP, worst price, insufficient liquidity and invalid data", () => {
  const w = walk(hl.asks, "1.5");
  assert.equal(w.limit.toNumber(), 102);
  assert.equal(w.vwap.toFixed(5), "101.33333");
  assert.throws(() => walk(hl.bids, "2.1"));
  for (const bad of [
    { ...book, bids: [] },
    { ...book, asks: [[99, 1]] },
    { ...book, bids: [[90, -1]] },
  ])
    assert.throws(() =>
      market("binance", "ETHUSDT", "perp", bad, 1, 1, 1, 0, 0, 8),
    );
});
test("funding sign and normalization, both entry and exit costs", () => {
  const result = compare(hl, cex, {
    baseSize: 1.503,
    hours: 8,
    hlSide: "sell",
    hlFeeBps: 0,
    cexFeeBps: 0,
  });
  assert.equal(result.baseSize, "1.5");
  assert.equal(result.hourlyFundingUsd, 0.075);
  assert.equal(result.expectedFundingUsd, 0.6);
  assert.equal(result.builderFeesUsd, 0.3);
  assert.equal(result.slippageUsd, 8);
  assert.equal(result.netExpectedPnlUsd, -7.7);
  assert.equal(result.basisBps, 0);
  assert.equal(result.breakevenHours, 110.66666667);
});
test("spot pays no funding, basis is a separate scenario, fee units are bps", () => {
  const s = market(
    "kraken",
    "ETHUSD",
    "spot",
    { asks: [[91, 1]], bids: [[89, 1]] },
    1,
    0.001,
    0.1,
    1,
    0,
    1,
  );
  const p = {
    baseSize: 0.301,
    hours: 12,
    hlSide: "sell",
    hlFeeBps: 5,
    cexFeeBps: 10,
  };
  const result = compare(hl, s, p);
  assert.equal(result.baseSize, "0.3");
  assert.equal(result.expectedFundingUsd, 0.36);
  assert.equal(result.entryFeesUsd, 0.04215);
  assert.equal(result.exitFeesUsd, 0.04185);
  assert.equal(result.ifBasisClosesPnlUsd, result.netExpectedPnlUsd + 3);
  assert.throws(() => compare(hl, s, { ...p, hlSide: "buy" }));
  assert.throws(() => compare(hl, s, { ...p, baseSize: 0.01 }));
  assert.throws(() => compare(hl, s, { ...p, baseSize: 0.0001 }));
});
test("unprofitable direction never breaks even and contracts convert to base", () => {
  const m = market(
    "kucoin",
    "ETHUSDTM",
    "perp",
    { asks: [[101, 3]], bids: [[99, 3]] },
    1,
    1,
    1,
    0,
    "-.001",
    4,
    0.1,
  );
  const r = compare(hl, m, {
    baseSize: 0.31,
    hours: 8,
    hlSide: "buy",
    hlFeeBps: 4,
    cexFeeBps: 5,
  });
  assert.equal(r.breakevenHours, null);
  assert.equal(r.legs[1].quantity, "3");
  assert.equal(r.expectedFundingUsd, -0.3);
  assert.throws(() =>
    compare(hl, m, {
      baseSize: 0.6,
      hours: 8,
      hlSide: "buy",
      hlFeeBps: 4,
      cexFeeBps: 5,
    }),
  );
});
test("reject off-grid limits, invalid funding, grids and contract units", () => {
  for (const [grid, rate, hours, unit] of [
    [0, 0, 8, 1],
    [1, "", 8, 1],
    [1, 0, 0, 1],
    [1, 0, 8, -1],
    [1, Infinity, 8, 1],
    [NaN, 0, 8, 1],
  ]) {
    assert.throws(() =>
      market(
        "bybit",
        "ETHUSDT",
        "perp",
        book,
        grid,
        1,
        1,
        0,
        rate,
        hours,
        unit,
      ),
    );
  }
  const m = market("bybit", "ETHUSDT", "perp", book, 2, 0.001, 0.001, 0, 0, 8);
  assert.throws(
    () =>
      compare(hl, m, {
        baseSize: 0.3,
        hlSide: "sell",
        hours: 1,
        hlFeeBps: 0,
        cexFeeBps: 0,
      }),
    /grid/,
  );
});
