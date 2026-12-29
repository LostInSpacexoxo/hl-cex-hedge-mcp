import nock from "nock";
import { randomBytes } from "node:crypto";

nock.disableNetConnect();
nock.enableNetConnect(/^127\.0\.0\.1(:\d+)?$/);
export const events = [];
export function fakeKeys() {
  process.env.HYPERLIQUID_PRIVATE_KEY = randomBytes(32).toString("hex");
  for (const name of [
    "BINANCE",
    "BYBIT",
    "OKX",
    "GATEIO",
    "BITGET",
    "KUCOIN",
    "KRAKEN",
  ]) {
    for (const key of ["API_KEY", "API_SECRET", "PASSPHRASE"])
      process.env[name + "_" + key] = randomBytes(32).toString("base64");
  }
}
const meta = { universe: [{ name: "ETH", szDecimals: 3 }] };
const symbol = "ETHUSDT",
  fundingRate = "0.0004",
  orderId = "123";
const book = {
  bids: [
    ["99.9", "0.2"],
    ["99.8", "5"],
  ],
  asks: [
    ["100.1", "0.2"],
    ["100.2", "5"],
  ],
};
const contracts = {
  bids: [
    ["99.9", 20],
    ["99.8", 500],
  ],
  asks: [
    ["100.1", 20],
    ["100.2", 500],
  ],
};
const levels = (rows) => rows.map(([p, s]) => ({ p, s }));
const info = {
  metaAndAssetCtxs: [meta, [{ funding: "0.0002" }]],
  allPerpMetas: [meta],
  perpDexs: [null],
  spotMeta: { tokens: [], universe: [] },
  l2Book: {
    coin: "ETH",
    time: Date.now(),
    levels: [
      [
        { px: "100.9", sz: "0.2" },
        { px: "100.8", sz: "8" },
      ],
      [
        { px: "101.1", sz: "0.2" },
        { px: "101.2", sz: "8" },
      ],
    ],
  },
  userRole: { role: "user" },
  maxBuilderFee: 100,
};
const binance = {
  symbols: [
    {
      symbol,
      contractType: "PERPETUAL",
      status: "TRADING",
      filters: [
        { filterType: "LOT_SIZE", stepSize: "0.01", minQty: ".01" },
        { filterType: "PRICE_FILTER", tickSize: ".1" },
        { filterType: "MIN_NOTIONAL", notional: "5" },
      ],
    },
  ],
};
const bybit = (result) => ({ retCode: 0, retMsg: "OK", result });
const ok = (data) => ({ code: "0", msg: "", data: [data] });
const bit = (data) => ({ code: "00000", msg: "success", data });
const ku = (data) => ({ code: "200000", data });
const kraken = (result) => ({ error: [], result });
const kf = (data) => ({ result: "success", ...data });
const spotPair = "ETHUSD",
  perp = "PF_ETHUSD";
let canceled = false;
let cancelAttempts = 0;
function reply(path, body, headers, method) {
  const url = new URL(path, "https://mock.invalid");
  const route = url.pathname,
    q = url.searchParams;
  const match = (s) => route.endsWith(s);
  const payload =
    typeof body === "string"
      ? Object.fromEntries(new URLSearchParams(body))
      : body;
  const event = {
    route,
    method,
    authenticated: !!(
      headers["x-mbx-apikey"] ||
      headers["x-bapi-api-key"] ||
      headers["ok-access-key"] ||
      headers["access-key"] ||
      headers["kc-api-key"] ||
      headers.key ||
      headers.apikey ||
      headers["api-key"]
    ),
  };
  events.push(event);
  if (route.includes("/futures/usdt/")) {
    Object.assign(event, {
      decimal: headers["x-gate-size-decimal"],
      gateChannel: headers["x-gate-channel-id"],
    });
  }
  if (match("/contracts/SOL_USDT"))
    return {
      name: "SOL_USDT",
      type: "direct",
      order_price_round: ".1",
      order_size_min: headers["x-gate-size-decimal"] === "1" ? "0.1" : 0,
      enable_decimal: true,
      funding_rate: fundingRate,
      funding_interval: 28800,
      quanto_multiplier: ".01",
    };
  if (match("/usdt/order_book") && q.get("contract") === "SOL_USDT")
    return {
      asks: [
        { p: "100.1", s: "0.5" },
        { p: "100.2", s: "100" },
      ],
      bids: [
        { p: "99.9", s: "0.2" },
        { p: "99.8", s: "100" },
      ],
    };
  if (route.includes("/futures/usdt/") && route.includes("/orders")) {
    if (method === "POST" && payload?.contract === "SOL_USDT") {
      Object.assign(event, {
        size: payload.size,
        signed: !!headers.sign,
      });
      return { id: 456 };
    }
    if (method === "GET" && match("/orders/456"))
      return {
        id: 456,
        status: "finished",
        left: headers["x-gate-size-decimal"] === "1" ? "-0.3" : 0,
      };
    if (method === "DELETE" && match("/orders/456")) return { id: 456 };
  }
  if (match("/order/realtime"))
    return bybit({
      list: [{ orderId, orderStatus: "PartiallyFilled", cumExecQty: "0.2" }],
    });
  if (match("/order/cancel")) return bybit({ orderId });
  if (match("/v5/trade/order") && method === "GET")
    return ok({
      ordId: orderId,
      state: "partially_filled",
      accFillSz: q.get("instId").endsWith("SWAP") ? "20" : "0.2",
    });
  if (match("/v5/trade/cancel-order"))
    return ok({ ordId: orderId, sCode: "0" });
  if (match("/trade/orderInfo"))
    return bit([{ orderId, status: "partially_filled", baseVolume: "0.2" }]);
  if (match("/order/detail"))
    return bit({ orderId, state: "partially_filled", baseVolume: "0.2" });
  if (match("/cancel-order")) return bit({ orderId });
  if (match("/orders/123")) {
    if (headers["kc-api-partner"])
      return ku({
        id: orderId,
        active: true,
        status: "open",
        dealSize: route.includes("/hf/") ? "0.2" : 20,
      });
    return {
      id: 123,
      status: "open",
      left: route.includes("/spot/") ? "0.22" : 22,
    };
  }
  if (match("/QueryOrders"))
    return kraken({ [orderId]: { status: "open", vol_exec: "0.2" } });
  if (match("/CancelOrder")) return kraken({ count: 1 });
  if (match("/orders/status"))
    return kf({
      orders: [{ order: { orderId, filled: 0.2 }, status: "ENTERED_BOOK" }],
    });
  if (match("/cancelorder"))
    return kf({ cancelStatus: { status: "cancelled" } });
  if (match("/info")) return info[body.type];
  if (match("/exchange")) {
    const { action, signature } = body;
    event.signed = !!signature?.r;
    event.referral = action.code;
    event.builder = action.builder;
    if (action.type === "order") {
      const status =
        process.env.MOCK_OUTCOME === "reject"
          ? { error: process.env.BINANCE_API_KEY }
          : {
              filled: { oid: 321, totalSz: action.orders[0].s, avgPx: "100.8" },
            };
      return {
        status: "ok",
        response: { type: "order", data: { statuses: [status] } },
      };
    }
    return { status: "ok", response: { type: "default" } };
  }
  if (match("/exchangeInfo")) return binance;
  if (match("/premiumIndex")) return { symbol, lastFundingRate: fundingRate };
  if (match("/fundingInfo")) return [{ symbol, fundingIntervalHours: 4 }];
  if (match("/depth")) return book;
  if (match("/instruments-info"))
    return bybit({
      list: [
        {
          symbol,
          status: "Trading",
          contractType: "LinearPerpetual",
          fundingInterval: 480,
          priceFilter: { tickSize: ".1" },
          lotSizeFilter: {
            basePrecision: ".01",
            qtyStep: ".01",
            minOrderQty: ".01",
            minNotionalValue: "5",
            minOrderAmt: "5",
          },
        },
      ],
    });
  if (match("/v5/market/tickers"))
    return bybit({ list: [{ symbol, fundingRate }] });
  if (match("/v5/market/orderbook"))
    return bybit({ a: book.asks, b: book.bids });
  if (match("/market/books"))
    return ok(q.get("instId").endsWith("SWAP") ? contracts : book);
  if (match("/public/instruments"))
    return ok({
      instId: q.get("instId"),
      state: "live",
      ctValCcy: "ETH",
      tickSz: ".1",
      lotSz: q.get("instType") === "SPOT" ? ".01" : "1",
      minSz: ".01",
      ctVal: ".01",
    });
  if (match("/funding-rate"))
    return ok({ fundingRate, nextFundingTime: "28800000", fundingTime: "0" });
  if (match("/spot/public/symbols"))
    return bit([
      {
        symbol,
        status: "online",
        pricePrecision: "1",
        quantityPrecision: "2",
        minTradeUSDT: "5",
      },
    ]);
  if (match("/spot/market/orderbook") || match("/merge-depth"))
    return bit(book);
  if (match("/market/contracts"))
    return bit([
      {
        symbol,
        symbolStatus: "normal",
        priceEndStep: "1",
        pricePlace: "1",
        sizeMultiplier: ".01",
        minTradeNum: ".01",
        minTradeUSDT: "5",
      },
    ]);
  if (match("/current-fund-rate"))
    return bit([{ symbol, fundingRate, fundingRateInterval: "8" }]);
  if (match("/contracts/ETH_USDT"))
    return {
      name: "ETH_USDT",
      type: "direct",
      order_price_round: ".1",
      order_size_min: 1,
      funding_rate: fundingRate,
      funding_interval: 28800,
      quanto_multiplier: ".01",
    };
  if (match("/usdt/order_book"))
    return { asks: levels(contracts.asks), bids: levels(contracts.bids) };
  if (match("/spot/order_book")) return book;
  if (match("/currency_pairs/ETH_USDT"))
    return {
      id: "ETH_USDT",
      trade_status: "tradable",
      amount_precision: 2,
      precision: 1,
      min_quote_amount: "5",
    };
  if (match("/contracts/ETHUSDTM"))
    return ku({
      symbol: "ETHUSDTM",
      status: "Open",
      tickSize: 0.1,
      lotSize: 1,
      multiplier: 0.01,
      fundingFeeRate: 0.0004,
      currentFundingRateGranularity: 28800000,
    });
  if (match("/depth100")) return ku(contracts);
  if (match("/level2_100")) return ku(book);
  if (match("/symbols/ETH-USDT"))
    return ku({
      symbol: "ETH-USDT",
      enableTrading: true,
      priceIncrement: ".1",
      baseIncrement: ".01",
      baseMinSize: ".01",
      minFunds: "5",
    });
  if (match("/AssetPairs"))
    return kraken({
      ETHUSD: {
        altname: spotPair,
        status: "online",
        tick_size: ".1",
        lot_decimals: 2,
        ordermin: ".01",
        costmin: "5",
      },
    });
  if (match("/Depth")) return kraken({ ETHUSD: book });
  if (match("/instruments"))
    return kf({
      instruments: [
        {
          symbol: perp,
          tradeable: true,
          contractValueTradePrecision: 2,
          tickSize: 0.1,
        },
      ],
    });
  if (match("/orderbook")) return kf({ orderBook: book });
  if (match("/tickers"))
    return kf({
      tickers: [
        { symbol: perp, tag: "perpetual", fundingRate: 0.04, markPrice: 100 },
      ],
    });
  if (match("/v1/order") || match("/v3/order")) {
    event.prefix = (
      q.get("newClientOrderId") ?? payload?.newClientOrderId
    )?.slice(0, 10);
    event.signed = !!(q.get("signature") || payload?.signature);
    if (method === "POST") {
      canceled = false;
      if (process.env.MOCK_OUTCOME === "lost") return null;
    }
    if (method === "DELETE") {
      if (q.get("orderId") !== orderId) throw Error("foreign cancellation");
      if (process.env.MOCK_OUTCOME === "defer" && ++cancelAttempts === 1)
        return null;
      canceled = true;
    }
    return {
      orderId: 123,
      status: canceled ? "EXPIRED" : "PARTIALLY_FILLED",
      executedQty: ".2",
    };
  }
  if (match("/order/create")) {
    event.signed = !!headers["x-bapi-sign"];
    event.channel = headers["x-referer"];
    return bybit({ orderId });
  }
  if (match("/trade/order")) {
    event.signed = !!headers["ok-access-sign"];
    event.channel = payload.tag;
    return ok({ sCode: "0", ordId: orderId });
  }
  if (match("/place-order")) {
    event.signed = !!headers["access-sign"];
    event.channel = headers["x-channel-api-code"];
    return bit({ orderId });
  }
  if (match("/orders")) {
    if (headers["kc-api-partner"]) {
      event.signed =
        !!headers["kc-api-sign"] && !!headers["kc-api-partner-sign"];
      event.channel = headers["kc-api-partner"];
      return ku({ orderId });
    }
    event.signed = !!headers.sign;
    event.channel = headers["x-gate-channel-id"];
    return { id: 123 };
  }
  if (match("/AddOrder") || match("/sendorder")) {
    event.signed = !!(headers.authent || headers["api-sign"]);
    event.channel = payload.broker ?? q.get("broker");
    return match("/AddOrder")
      ? kraken({ txid: [orderId] })
      : kf({ sendStatus: { order_id: orderId, status: "placed" } });
  }
}
for (const method of ["GET", "POST", "DELETE"]) {
  nock(/^https:\/\//)
    .persist()
    .intercept(/.*/, method)
    .reply(function (path, body) {
      const data = reply(path, body, this.req.headers, method);
      return data == null
        ? [503, { message: process.env.BINANCE_API_KEY }]
        : [200, data];
    });
}
