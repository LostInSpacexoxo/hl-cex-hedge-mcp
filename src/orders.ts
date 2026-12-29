import { network, gateFuturesNetwork } from "./network.js";
import { randomUUID } from "node:crypto";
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
import { check, decimal, type Plan } from "./math.js";

type Leg = Plan["legs"][number];
export type Update = {
  state: "closed" | "open" | "unknown" | "rejected";
  filled?: unknown;
};
export interface Ticket {
  prepare?(): Promise<void>;
  submit(): Promise<{ id?: unknown; update?: Update }>;
  status(id: string): Promise<Update>;
  cancel(id: string): Promise<unknown>;
}
function state(status: unknown, filled: unknown): Update {
  const value = String(status).toLowerCase();
  if (
    [
      "filled",
      "fully_executed",
      "cancelled",
      "canceled",
      "closed",
      "expired",
      "expired_in_match",
      "finished",
      "done",
      "rejected",
      "deactivated",
      "partiallyfilledcanceled",
      "partiallyfilledcancelled",
      "mmp_canceled",
      "ioccanceled",
      "ioccancelled",
    ].includes(value)
  )
    return { state: "closed", filled };
  if (
    [
      "live",
      "new",
      "open",
      "partiallyfilled",
      "partially_filled",
      "partial_fill",
      "entered_book",
      "pending",
    ].includes(value)
  )
    return { state: "open", filled };
  return { state: "unknown", filled };
}
function env(key: string) {
  const value = process.env[key];
  check(value && value.trim(), "Missing environment credentials");
  return value;
}
export function ticket(leg: Leg): Ticket {
  const { venue, symbol, side, quantity: size, limit: price } = leg;
  const spot = leg.kind === "spot";
  if (venue === "hyperliquid") {
    const privateKey = env("HYPERLIQUID_PRIVATE_KEY");
    check(/^(0x)?[0-9a-f]{64}$/i.test(privateKey), "Invalid signing key");
    const c = new Hyperliquid(
      { privateKey, accountAddress: process.env.HYPERLIQUID_ACCOUNT_ADDRESS },
      network,
    );
    return {
      async prepare() {
        const [asset] = await Promise.all([
          c.resolveAsset(symbol),
          c.getAccountAddress(),
        ]);
        check(
          asset.kind === "perp" && asset.canonicalName === symbol,
          "Invalid Hyperliquid instrument",
        );
      },
      async submit() {
        const result = await c.submitOrder({
          orders: [
            {
              a: symbol,
              b: side === "buy",
              p: price,
              s: size,
              r: false,
              t: { limit: { tif: "Ioc" } },
            },
          ],
        });
        check(result.status === "ok");
        const status = result.response.data.statuses[0];
        if ("error" in status)
          return { update: { state: "rejected", filled: 0 } };
        if ("filled" in status)
          return {
            id: status.filled.oid,
            update: { state: "closed", filled: status.filled.totalSz },
          };
        return { id: status.resting.oid };
      },
      async status(id) {
        const r = await c.getOrderStatus({ oid: id });
        check(r.status === "order" && String(r.order.order.oid) === id);
        const { origSz, sz } = r.order.order;
        return state(
          r.order.status,
          r.order.status === "filled"
            ? origSz
            : decimal(origSz).minus(decimal(sz, false)).toFixed(),
        );
      },
      cancel: (id) =>
        c.cancelOrders({ cancels: [{ a: symbol, o: Number(id) }] }),
    };
  }
  const prefix = venue.toUpperCase();
  const apiKey = env(prefix + "_API_KEY"),
    apiSecret = env(prefix + "_API_SECRET");
  const pass = () => env(prefix + "_PASSPHRASE");
  switch (venue) {
    case "binance": {
      const config = {
        api_key: apiKey,
        api_secret: apiSecret,
        disableTimeSync: true,
      };
      const c = spot
        ? new MainClient(config, network)
        : new USDMClient(config, network);
      const params = {
        symbol,
        side: side === "buy" ? ("BUY" as const) : ("SELL" as const),
        type: "LIMIT" as const,
        timeInForce: "IOC" as const,
        quantity: size,
        price,
      };
      return {
        async submit() {
          const r =
            c instanceof MainClient
              ? await c.submitNewOrder({
                  ...params,
                  newOrderRespType: "RESULT",
                })
              : await c.submitNewOrder({
                  ...params,
                  quantity: Number(size),
                  price: Number(price),
                  newOrderRespType: "RESULT",
                });
          return { id: r.orderId, update: state(r.status, r.executedQty) };
        },
        async status(orderId) {
          const r = await c.getOrder({ symbol, orderId });
          check(String(r.orderId) === orderId);
          return state(r.status, r.executedQty);
        },
        cancel: (orderId) => c.cancelOrder({ symbol, orderId }),
      };
    }
    case "bybit": {
      const c = new Bybit({ key: apiKey, secret: apiSecret }, network);
      const args = {
        category: spot ? ("spot" as const) : ("linear" as const),
        symbol,
      };
      return {
        async submit() {
          const r = await c.submitOrder({
            ...args,
            side: side === "buy" ? "Buy" : "Sell",
            orderType: "Limit",
            timeInForce: "IOC",
            qty: size,
            price,
          });
          check(r.retCode === 0);
          return { id: r.result.orderId };
        },
        async status(orderId) {
          const query = { ...args, orderId };
          const active = (await c.getActiveOrders(query)).result.list.find(
            (x) => x.orderId === orderId,
          );
          const r =
            active ??
            (await c.getHistoricOrders(query)).result.list.find(
              (x) => x.orderId === orderId,
            );
          check(r);
          return state(r.orderStatus, r.cumExecQty);
        },
        cancel: (orderId) => c.cancelOrder({ ...args, orderId }),
      };
    }
    case "okx": {
      const c = new Okx({ apiKey, apiSecret, apiPass: pass() }, network),
        instId = symbol;
      return {
        async submit() {
          const [r] = await c.submitOrder({
            instId,
            tdMode: spot ? "cash" : "cross",
            side,
            ordType: "ioc",
            sz: size,
            px: price,
          });
          check(String(r.sCode) === "0");
          return { id: r.ordId };
        },
        async status(ordId) {
          const [r] = await c.getOrderDetails({ instId, ordId });
          check(r.ordId === ordId);
          return state(r.state, r.accFillSz);
        },
        cancel: (ordId) => c.cancelOrder({ instId, ordId }),
      };
    }
    case "bitget": {
      const c = new Bitget({ apiKey, apiSecret, apiPass: pass() }, network);
      const args = {
        symbol,
        side,
        orderType: "limit" as const,
        force: "ioc" as const,
        size,
        price,
      };
      const futures = {
        productType: "USDT-FUTURES" as const,
        symbol,
        marginCoin: "USDT",
      };
      return {
        async submit() {
          const r = spot
            ? await c.spotSubmitOrder(args)
            : await c.futuresSubmitOrder({
                ...args,
                ...futures,
                marginMode: "crossed",
              });
          return { id: r.data.orderId };
        },
        async status(orderId) {
          const r = spot
            ? (await c.getSpotOrder({ orderId })).data[0]
            : (await c.getFuturesOrder({ ...futures, orderId })).data;
          check(r.orderId === orderId);
          return state("state" in r ? r.state : r.status, r.baseVolume);
        },
        cancel: (orderId) =>
          spot
            ? c.spotCancelOrder({ symbol, orderId })
            : c.futuresCancelOrder({ ...futures, orderId }),
      };
    }
    case "gateio": {
      const c = new Gate(
          { apiKey, apiSecret },
          spot ? network : gateFuturesNetwork,
        ),
        settle = "usdt" as const,
        currency_pair = symbol;
      return {
        async submit() {
          const r = spot
            ? await c.submitSpotOrder({
                currency_pair,
                side,
                type: "limit",
                amount: size,
                price,
                time_in_force: "ioc",
              })
            : await c.submitFuturesOrder({
                settle,
                contract: symbol,
                size: Number(size) * (side === "buy" ? 1 : -1),
                price,
                tif: "ioc",
              });
          return { id: r.id };
        },
        async status(order_id) {
          const r = spot
            ? await c.getSpotOrder({ currency_pair, order_id })
            : await c.getFuturesOrder({ settle, order_id });
          check(String(r.id) === order_id);
          return state(
            r.status,
            decimal(size).minus(decimal(r.left, false).abs()).toFixed(),
          );
        },
        cancel: (order_id) =>
          spot
            ? c.cancelSpotOrder({ currency_pair, order_id })
            : c.cancelFuturesOrder({ settle, order_id }),
      };
    }
    case "kucoin": {
      const config = { apiKey, apiSecret, apiPassphrase: pass() };
      const args = {
        symbol,
        side,
        clientOid: randomUUID(),
        type: "limit" as const,
        price,
        timeInForce: "IOC" as const,
      };
      if (spot) {
        const c = new KuSpot(config, network);
        return {
          async submit() {
            return {
              id: (await c.submitHFOrder({ ...args, size })).data.orderId,
            };
          },
          async status(orderId) {
            const { data: r } = await c.getHFOrderDetailsByOrderId({
              symbol,
              orderId,
            });
            check(r.id === orderId);
            return state(
              r.active === false ? "done" : r.active ? "open" : "unknown",
              r.dealSize,
            );
          },
          cancel: (orderId) => c.cancelHFOrder({ symbol, orderId }),
        };
      }
      const c = new Kucoin(config, network);
      return {
        async submit() {
          return {
            id: (
              await c.submitOrder({ ...args, size: Number(size), leverage: 1 })
            ).data.orderId,
          };
        },
        async status(orderId) {
          const { data: r } = await c.getOrderByOrderId({ orderId });
          check(r.id === orderId);
          return state(r.status, r.dealSize);
        },
        cancel: (orderId) => c.cancelOrderById({ orderId }),
      };
    }
    case "kraken": {
      if (spot) {
        const c = new KrakenSpot({ apiKey, apiSecret }, network);
        return {
          async submit() {
            return {
              id: (
                await c.submitOrder({
                  pair: symbol,
                  type: side,
                  ordertype: "limit",
                  volume: size,
                  price,
                  timeinforce: "IOC",
                })
              ).result.txid?.[0],
            };
          },
          async status(txid) {
            const r = (await c.getOrders({ txid })).result[txid];
            return state(r.status, r.vol_exec);
          },
          cancel: (txid) => c.cancelOrder({ txid }),
        };
      }
      const c = new Kraken({ apiKey, apiSecret }, network);
      return {
        async submit() {
          const { sendStatus: r } = await c.submitOrder({
            symbol,
            side,
            size: Number(size),
            orderType: "ioc",
            limitPrice: Number(price),
          });
          return {
            id: r.order_id,
            update:
              r.status === "filled"
                ? { state: "closed", filled: size }
                : undefined,
          };
        },
        async status(id) {
          const r = (await c.getOrderStatus({ orderIds: [id] })).orders.find(
            (x) => x.order.orderId === id,
          );
          check(r);
          return state(r.status, r.order.filled);
        },
        cancel: (order_id) => c.cancelOrder({ order_id }),
      };
    }
  }
}
