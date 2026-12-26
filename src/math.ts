import { Decimal as D } from "decimal.js";

export const exchanges = [
  "binance",
  "bybit",
  "okx",
  "bitget",
  "gateio",
  "kucoin",
  "kraken",
] as const;
export type Cex = (typeof exchanges)[number];
export type Kind = "spot" | "perp";
export type Side = "buy" | "sell";
export class Guard extends Error {}
export function check(
  condition: unknown,
  message = "Invalid or unavailable venue data",
): asserts condition {
  if (!condition) throw new Guard(message);
}
export function decimal(value: unknown, positive = true) {
  check(
    typeof value === "number" ||
      (typeof value === "string" &&
        /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)),
  );
  const n = new D(value);
  check(
    n.isFinite() &&
      (!positive || n.gt(0)) &&
      Math.abs(n.e) <= 30 &&
      n.sd() <= 20,
  );
  return n;
}
export function tickHL(price: number, szDecimals: number) {
  check(Number.isInteger(szDecimals) && szDecimals >= 0 && szDecimals <= 6);
  return new D(10)
    .pow(Math.min(0, Math.max(szDecimals - 6, decimal(price).e - 4)))
    .toNumber();
}
export function commonLot(a: D, b: D) {
  const scale = new D(10).pow(Math.max(a.dp(), b.dp()));
  let x = BigInt(a.mul(scale).toFixed()),
    y = BigInt(b.mul(scale).toFixed());
  const product = x * y;
  while (y) [x, y] = [y, x % y];
  return new D(String(product / x)).div(scale);
}
type Book = { bids: readonly unknown[]; asks: readonly unknown[] };
type Level = { price: D; size: D };
export function market(
  venue: Cex | "hyperliquid",
  symbol: string,
  kind: Kind,
  book: Book,
  tick: unknown,
  lot: unknown,
  min: unknown,
  minUsd: unknown,
  rate: unknown,
  interval: unknown,
  multiplier: unknown = 1,
) {
  const unit = decimal(multiplier);
  function levels(rows: readonly unknown[], sign: number) {
    check(Array.isArray(rows) && rows.length > 0, "Missing liquidity");
    return rows
      .map((row) => {
        check(Array.isArray(row));
        return { price: decimal(row[0]), size: decimal(row[1]).mul(unit) };
      })
      .sort((a, b) => sign * a.price.cmp(b.price));
  }
  const bids = levels(book.bids, -1),
    asks = levels(book.asks, 1);
  check(bids[0].price.lt(asks[0].price), "Crossed book");
  const mid = bids[0].price.plus(asks[0].price).div(2);
  const funding = decimal(rate, false),
    intervalHours = decimal(interval);
  check(
    funding.abs().lte(1) && intervalHours.lte(24) && intervalHours.gte(1 / 60),
  );
  const minimumUsd = decimal(minUsd, false);
  check(minimumUsd.gte(0));
  return {
    venue,
    symbol,
    kind,
    bids,
    asks,
    mid,
    unit,
    tick: decimal(tick),
    lot: decimal(lot).mul(unit),
    minimum: decimal(min).mul(unit),
    minimumUsd,
    funding,
    intervalHours,
  };
}
export type Market = ReturnType<typeof market>;
export function walk(levels: Level[], size: D.Value) {
  const qty = new D(size);
  check(qty.gt(0), "Invalid quantity");
  let left = qty,
    total = new D(0);
  for (const { price, size } of levels) {
    const take = D.min(left, size);
    total = total.plus(price.mul(take));
    left = left.minus(take);
    if (left.isZero()) return { vwap: total.div(qty), limit: price, total };
  }
  throw new Guard("Insufficient L2 liquidity");
}

export interface Params {
  baseSize: number;
  hours: number;
  hlSide: Side;
  hlFeeBps: number;
  cexFeeBps: number;
}
const display = (n: D) => n.toDecimalPlaces(8).toNumber();
export function compare(hl: Market, cex: Market, p: Params) {
  check(
    cex.kind !== "spot" || p.hlSide === "sell",
    "Spot requires a Hyperliquid short",
  );
  const lot = commonLot(hl.lot, cex.lot);
  const size = decimal(p.baseSize).dividedToIntegerBy(lot).mul(lot);
  check(size.gt(0), "Below common lot");
  function leg(m: Market, side: Side, bps: number) {
    const buy = side === "buy";
    const entry = walk(buy ? m.asks : m.bids, size),
      exit = walk(buy ? m.bids : m.asks, size);
    check(
      size.gte(m.minimum) && size.mul(entry.limit).gte(m.minimumUsd),
      "Below venue minimum",
    );
    check(entry.limit.mod(m.tick).isZero(), "Off-grid book price");
    const income = m.mid
      .mul(size)
      .mul(m.funding)
      .div(m.intervalHours)
      .mul(buy ? -1 : 1);
    const slippage = entry.total.minus(exit.total).abs();
    const fee = decimal(bps, false).div(10000);
    check(fee.gte(0) && fee.lte(1));
    const entryFee = fee.mul(entry.total),
      exitFee = fee.mul(exit.total);
    const gross = size.mul(D.max(m.mid, entry.limit));
    return {
      income,
      slippage,
      entryFee,
      exitFee,
      gross,
      builder: m === hl ? entry.total.plus(exit.total).mul(".001") : new D(0),
      details: {
        venue: m.venue,
        symbol: m.symbol,
        kind: m.kind,
        side,
        quantity: size.div(m.unit).toFixed(),
        unitBase: m.unit.toFixed(),
        lotBase: m.lot.toFixed(),
        tick: m.tick.toFixed(),
        limit: entry.limit.toFixed(),
        mid: m.mid.toNumber(),
        entryVwap: display(entry.vwap),
        exitVwap: display(exit.vwap),
        entrySlippageUsd: display(entry.total.minus(m.mid.mul(size)).abs()),
        exitSlippageUsd: display(exit.total.minus(m.mid.mul(size)).abs()),
        fundingRate: m.funding.toNumber(),
        intervalHours: m.kind === "spot" ? null : m.intervalHours.toNumber(),
        hourlyRate: m.funding.div(m.intervalHours).toNumber(),
        feeBps: bps,
      },
    };
  }
  const a = leg(hl, p.hlSide, p.hlFeeBps),
    b = leg(cex, p.hlSide === "buy" ? "sell" : "buy", p.cexFeeBps);
  const hourly = a.income.plus(b.income),
    expected = hourly.mul(decimal(p.hours));
  const slippage = a.slippage.plus(b.slippage),
    entryFees = a.entryFee.plus(b.entryFee),
    exitFees = a.exitFee.plus(b.exitFee);
  const costs = slippage.plus(entryFees).plus(exitFees).plus(a.builder);
  const pnl = expected.minus(costs);
  const spread = hl.mid.minus(cex.mid);
  return {
    baseSize: size.toFixed(),
    commonLot: lot.toFixed(),
    grossUsd: a.gross.plus(b.gross).toFixed(),
    hours: p.hours,
    basisBps: display(spread.div(cex.mid).mul(10000)),
    hourlyFundingUsd: display(hourly),
    expectedFundingUsd: display(expected),
    slippageUsd: display(slippage),
    entryFeesUsd: display(entryFees),
    exitFeesUsd: display(exitFees),
    builderFeesUsd: display(a.builder),
    totalCostUsd: display(costs),
    netExpectedPnlUsd: display(pnl),
    ifBasisClosesPnlUsd: display(
      pnl.plus(spread.mul(size).mul(p.hlSide === "sell" ? 1 : -1)),
    ),
    breakevenHours: hourly.gt(0) ? display(costs.div(hourly)) : null,
    legs: [a.details, b.details],
  };
}
export type Plan = ReturnType<typeof compare>;
