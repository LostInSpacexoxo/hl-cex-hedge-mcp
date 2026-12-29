import { network, gateFuturesNetwork } from "./network.js";
import { RestClient as Hyperliquid } from "@siebly/hyperliquid-api";
import {
  SpotClient as KrakenSpot,
  DerivativesClient as Kraken,
} from "@siebly/kraken-api";
import { MainClient, USDMClient } from "binance";
import { RestClientV5 as Bybit } from "bybit-api";
import { RestClient as Okx } from "okx-api";
import { RestClientV2 as Bitget } from "bitget-api";
import { RestClient as Gate } from "gateio-api";
import { SpotClient as KuSpot, FuturesClient as Kucoin } from "kucoin-api";
import { Decimal as D } from "decimal.js";
import {
  check,
  decimal,
  market,
  tickHL,
  type Cex,
  type Kind,
  type Market,
} from "./math.js";

function step(places: unknown) {
  const n = decimal(places, false);
  check(n.isInteger() && n.gte(0) && n.lte(18));
  return new D(10).pow(n.neg()).toFixed();
}
export async function hyperliquid(coin: string) {
  const client = new Hyperliquid({}, network);
  const [[meta, ctx], book] = await Promise.all([
    client.getPerpAssetContexts(),
    client.getOrderBook({ coin }),
  ]);
  const i = meta.universe.findIndex((x) => x.name === coin);
  check(i >= 0 && !meta.universe[i].isDelisted && book.coin === coin);
  const sz = meta.universe[i].szDecimals;
  const [bids, asks] = book.levels.map((side) =>
    side.map((row) => [row.px, row.sz]),
  );
  return market(
    "hyperliquid",
    coin,
    "perp",
    { bids, asks },
    tickHL(Number(bids[0][0]), sz),
    step(sz),
    step(sz),
    10,
    ctx[i].funding,
    1,
  );
}
export async function central(
  venue: Cex,
  coin: string,
  kind: Kind,
): Promise<Market> {
  const spot = kind === "spot",
    symbol = coin + "USDT";
  const xbt = coin === "BTC" ? "XBT" : coin;
  switch (venue) {
    case "binance": {
      const c = spot
        ? new MainClient({ disableTimeSync: true }, network)
        : new USDMClient({ disableTimeSync: true }, network);
      const [info, book, mark, intervals] = await Promise.all([
        c.getExchangeInfo(),
        c.getOrderBook({ symbol, limit: 100 }),
        c instanceof USDMClient ? c.getMarkPrice({ symbol }) : null,
        c instanceof USDMClient ? c.getFundingRates() : [],
      ]);
      const inst = info.symbols.find((s) => s.symbol === symbol);
      check(
        inst?.status === "TRADING" &&
          (spot ||
            ("contractType" in inst && inst.contractType === "PERPETUAL")),
      );
      const filter = (type: string) =>
        inst.filters.find((f) => f.filterType === type) as
          | Record<string, unknown>
          | undefined;
      const lot = filter("LOT_SIZE"),
        notional = filter("NOTIONAL") ?? filter("MIN_NOTIONAL");
      return market(
        venue,
        symbol,
        kind,
        book,
        filter("PRICE_FILTER")?.tickSize,
        lot?.stepSize,
        lot?.minQty,
        notional?.minNotional ?? notional?.notional,
        spot ? 0 : mark?.lastFundingRate,
        spot
          ? 1
          : (intervals.find((x) => x.symbol === symbol)?.fundingIntervalHours ??
              8),
      );
    }
    case "bybit": {
      const c = new Bybit({}, network);
      const { result: book } = await c.getOrderbook({
        category: spot ? "spot" : "linear",
        symbol,
        limit: 50,
      });
      const levels = { bids: book.b, asks: book.a };
      if (spot) {
        const {
          result: {
            list: [i],
          },
        } = await c.getInstrumentsInfo({ category: "spot", symbol });
        check(i.symbol === symbol && i.status === "Trading");
        return market(
          venue,
          symbol,
          kind,
          levels,
          i.priceFilter.tickSize,
          i.lotSizeFilter.basePrecision,
          Number(i.lotSizeFilter.minOrderQty) > 0
            ? i.lotSizeFilter.minOrderQty
            : i.lotSizeFilter.basePrecision,
          i.lotSizeFilter.minOrderAmt,
          0,
          1,
        );
      }
      const args = { category: "linear" as const, symbol };
      const [
        {
          result: {
            list: [i],
          },
        },
        {
          result: {
            list: [t],
          },
        },
      ] = await Promise.all([c.getInstrumentsInfo(args), c.getTickers(args)]);
      check(
        i.symbol === symbol &&
          i.status === "Trading" &&
          i.contractType === "LinearPerpetual" &&
          t.symbol === symbol,
      );
      return market(
        venue,
        symbol,
        kind,
        levels,
        i.priceFilter.tickSize,
        i.lotSizeFilter.qtyStep,
        i.lotSizeFilter.minOrderQty,
        i.lotSizeFilter.minNotionalValue,
        t.fundingRate,
        Number(i.fundingInterval) / 60,
      );
    }
    case "okx": {
      const c = new Okx({}, network),
        instId = coin + "-USDT" + (spot ? "" : "-SWAP");
      const [[i], [book], [r]] = await Promise.all([
        c.getInstruments({ instType: spot ? "SPOT" : "SWAP", instId }),
        c.getOrderBook({ instId, sz: "100" }),
        spot ? [] : c.getFundingRate({ instId }),
      ]);
      check(
        i.instId === instId &&
          i.state === "live" &&
          (spot || i.ctValCcy === coin),
      );
      return market(
        venue,
        instId,
        kind,
        book,
        i.tickSz,
        i.lotSz,
        i.minSz,
        0,
        spot ? 0 : r.fundingRate,
        spot
          ? 1
          : (Number(r.nextFundingTime) - Number(r.fundingTime)) / 3600000,
        spot ? 1 : i.ctVal,
      );
    }
    case "bitget": {
      const c = new Bitget({}, network);
      if (spot) {
        const [
          {
            data: [i],
          },
          { data: book },
        ] = await Promise.all([
          c.getSpotSymbolInfo({ symbol }),
          c.getSpotOrderBookDepth({ symbol }),
        ]);
        check(i.symbol === symbol && i.status === "online");
        const lot = step(i.quantityPrecision);
        return market(
          venue,
          symbol,
          kind,
          book,
          step(i.pricePrecision),
          lot,
          Number(i.minTradeAmount) > 0 ? i.minTradeAmount : lot,
          i.minTradeUSDT,
          0,
          1,
        );
      }
      const args = { symbol, productType: "USDT-FUTURES" as const };
      const [{ data: items }, { data: book }, { data: rates }] =
        await Promise.all([
          c.getFuturesContractConfig(args),
          c.getFuturesMergeDepth({ ...args, precision: "scale0", limit: "50" }),
          c.getFuturesCurrentFundingRate(args),
        ]);
      const i = items.find((x) => x.symbol === symbol),
        r = rates.find((x) => x.symbol === symbol);
      check(i?.symbolStatus === "normal" && r);
      return market(
        venue,
        symbol,
        kind,
        book,
        decimal(i.priceEndStep).mul(step(i.pricePlace)).toFixed(),
        i.sizeMultiplier,
        i.minTradeNum,
        i.minTradeUSDT,
        r.fundingRate,
        r.fundingRateInterval || i.fundInterval,
      );
    }
    case "gateio": {
      const c = new Gate({}, kind === "spot" ? network : gateFuturesNetwork),
        contract = coin + "_USDT";
      if (spot) {
        const args = { currency_pair: contract };
        const [i, book] = await Promise.all([
          c.getSpotCurrencyPair(args),
          c.getSpotOrderBook({ ...args, limit: 100 }),
        ]);
        check(i.id === contract && i.trade_status === "tradable");
        const lot = step(i.amount_precision);
        return market(
          venue,
          contract,
          kind,
          book,
          step(i.precision),
          lot,
          Number(i.min_base_amount) > 0 ? i.min_base_amount : lot,
          i.min_quote_amount,
          0,
          1,
        );
      }
      const args = { contract, settle: "usdt" as const };
      const [i, book] = await Promise.all([
        c.getFuturesContract(args),
        c.getFuturesOrderBook({ ...args, limit: 100 }),
      ]);
      check(i.name === contract && !i.in_delisting && i.type === "direct");
      const levels = (rows: typeof book.asks) => rows.map((x) => [x.p, x.s]);
      return market(
        venue,
        contract,
        kind,
        { asks: levels(book.asks), bids: levels(book.bids) },
        i.order_price_round,
        i.enable_decimal ? i.order_size_min : 1,
        i.order_size_min,
        0,
        i.funding_rate,
        Number(i.funding_interval) / 3600,
        i.quanto_multiplier,
      );
    }
    case "kucoin": {
      if (spot) {
        const c = new KuSpot({}, network),
          args = { symbol: coin + "-USDT" };
        const [{ data: i }, { data: book }] = await Promise.all([
          c.getSymbol(args),
          c.getOrderBookLevel100(args),
        ]);
        check(i.symbol === args.symbol && i.enableTrading);
        return market(
          venue,
          args.symbol,
          kind,
          book,
          i.priceIncrement,
          i.baseIncrement,
          i.baseMinSize,
          i.minFunds,
          0,
          1,
        );
      }
      const c = new Kucoin({}, network),
        args = { symbol: xbt + "USDTM" };
      const [{ data: i }, { data: book }] = await Promise.all([
        c.getSymbol(args),
        c.getPartOrderBookLevel2Depth100(args),
      ]);
      check(i.symbol === args.symbol && i.status === "Open" && !i.isInverse);
      return market(
        venue,
        args.symbol,
        kind,
        book,
        i.tickSize,
        i.lotSize,
        i.lotSize,
        0,
        i.fundingFeeRate,
        (i.currentFundingRateGranularity || i.fundingRateGranularity) / 3600000,
        i.multiplier,
      );
    }
    case "kraken": {
      if (spot) {
        const c = new KrakenSpot({}, network),
          pair = xbt + "USD";
        const [info, book] = await Promise.all([
          c.getAssetPairs({ pair }),
          c.getOrderBook({ pair, count: 100 }),
        ]);
        const i = Object.values(info.result)[0];
        check(i.altname === pair && i.status === "online");
        return market(
          venue,
          pair,
          kind,
          Object.values(book.result)[0],
          i.tick_size ?? step(i.pair_decimals),
          step(i.lot_decimals),
          i.ordermin,
          i.costmin,
          0,
          1,
        );
      }
      const c = new Kraken({}, network),
        pair = "PF_" + xbt + "USD";
      const [{ instruments }, { orderBook }, { tickers }] = await Promise.all([
        c.getInstruments(),
        c.getOrderbook({ symbol: pair }),
        c.getTickers(),
      ]);
      const i = instruments.find((x) => x.symbol === pair),
        t = tickers.find((x) => x.symbol === pair);
      check(
        i?.tradeable &&
          t &&
          !t.suspended &&
          !t.postOnly &&
          t.tag === "perpetual",
      );
      const lot = step(i.contractValueTradePrecision);
      return market(
        venue,
        pair,
        kind,
        orderBook,
        i.tickSize,
        lot,
        lot,
        0,
        t.relativeFundingRate ??
          decimal(t.fundingRate, false).div(decimal(t.markPrice)).toFixed(),
        1,
      );
    }
  }
}
