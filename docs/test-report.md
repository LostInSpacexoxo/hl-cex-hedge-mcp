# v0.1.0 verification — 2026-12-26

Node 24.22.1 and npm 11.21.1 on Linux. All exchange traffic in the runs reported here used local HTTP interception. The client-to-server stdio pipes and loopback HTTP connections were real. The test process generated disposable signing inputs in memory. No real credentials, production exchange requests or live orders were used.

| Command | Result |
| --- | --- |
| `npm ci --ignore-scripts --no-audit --no-fund` | Clean lockfile install passed. npm warned that ESLint 9.39.5 is deprecated. |
| `npm run typecheck` | Passed |
| `npm run build` | Passed |
| `npm run lint` | Passed |
| `npm test` | 38 passed, zero failed or skipped |
| `node scripts/examples.mjs` | Passed twice with identical mocked output |
| `npm run verify:package` | Passed. 18 files, temporary install, CLI help, ESM import, client initialization and seven tools |
| `npm run test:live` without opt-in | Exited 1 as required |

The enabled public probe was **not run** under the no-production-API rule. It starts the CLI with only PATH in its environment, checks ETH spot and perpetual data on both transports, reports each venue and fails on missing data. Exchange availability, current response formats, account permissions and live acceptance of orders remain unverified.

## What the tests establish

- Both built-server transports completed `initialize`, `notifications/initialized`, `tools/list` and `tools/call`. Tests check the instructions, write disclosures, input schemas, all four annotation hints, unknown tools, unrecognized credential fields and default dry runs. Stdio exits on EOF, HTTP exits on SIGTERM, and foreign Host and Origin values were refused. The official MCP client also exercised HTTP and the installed stdio binary.
- The mocked scan returned 21 opportunities across the seven CEXs, sorted by net expected PnL. The 14 CEX market tests check keyless GETs, signed submissions, fill queries and cancellation. Attribution checks cover Binance client ID prefixes, Bybit referral headers, OKX tags, Bitget and Gate.io channels, KuCoin partner headers and signatures, and Kraken broker fields. The Hyperliquid test observes the signed SIEBLY referral and builder fee field of 100.
- The execution tests submit both legs with fake signing inputs. A rejected short and a partially filled long left +0.2 ETH after cancellation. A lost long acknowledgement left a known −0.42 ETH short and an unknown final residual. A failed cleanup kept the long open until explicit cancellation confirmed −0.22 ETH residual. Both transports refused overlapping submissions, missing consent, missing credentials and caller-supplied order IDs. Tests also injected a fake credential into venue errors and checked response text and output streams.
- Domain checks include non-dividing lot increments, tick rules, native contract conversion, malformed and crossed books, insufficient liquidity, minimums, side selection, signed funding, spot, fee units and nonpositive carry. Ledger tests cover the $100 boundary, excessive order counts, preflight failure, contradictory fills, unknown outcomes and scoped cancellation.

## Captured experiment

Run `npm run build` and `node scripts/examples.mjs` from the checkout. The following is the actual output with **mocked exchange data**. Each block contains a JSON-RPC request and its response's `result.structuredContent`. The client checks that the text representation matches it. The two-level fills and lot rounding produce equal 0.42 ETH legs. Breakeven exceeds the requested 48 hours even though the initial basis is 100 bps.

~~~text
Mocked stdio
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"calculate_hedge_breakeven","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48}}}
{
  "baseSize": "0.42",
  "commonLot": "0.01",
  "grossUsd": "84.504",
  "hours": 48,
  "basisBps": 100,
  "hourlyFundingUsd": 0.004284,
  "expectedFundingUsd": 0.205632,
  "slippageUsd": 0.256,
  "entryFeesUsd": 0.0442986,
  "exitFeesUsd": 0.0442794,
  "builderFeesUsd": 0.08484,
  "totalCostUsd": 0.429418,
  "netExpectedPnlUsd": -0.223786,
  "ifBasisClosesPnlUsd": 0.196214,
  "breakevenHours": 100.23762838,
  "legs": [
    {
      "venue": "hyperliquid",
      "symbol": "ETH",
      "kind": "perp",
      "side": "sell",
      "quantity": "0.42",
      "unitBase": "1",
      "lotBase": "0.001",
      "tick": "0.01",
      "limit": "100.8",
      "mid": 101,
      "entryVwap": 100.84761905,
      "exitVwap": 101.15238095,
      "entrySlippageUsd": 0.064,
      "exitSlippageUsd": 0.064,
      "fundingRate": 0.0002,
      "intervalHours": 1,
      "hourlyRate": 0.0002,
      "feeBps": 4.5
    },
    {
      "venue": "binance",
      "symbol": "ETHUSDT",
      "kind": "perp",
      "side": "buy",
      "quantity": "0.42",
      "unitBase": "1",
      "lotBase": "0.01",
      "tick": "0.1",
      "limit": "100.2",
      "mid": 100,
      "entryVwap": 100.15238095,
      "exitVwap": 99.84761905,
      "entrySlippageUsd": 0.064,
      "exitSlippageUsd": 0.064,
      "fundingRate": 0.0004,
      "intervalHours": 4,
      "hourlyRate": 0.0001,
      "feeBps": 6
    }
  ]
}
Mocked stdio
{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48}}}
{
  "dryRun": true,
  "baseSize": "0.42",
  "commonLot": "0.01",
  "grossUsd": "84.504",
  "hours": 48,
  "basisBps": 100,
  "hourlyFundingUsd": 0.004284,
  "expectedFundingUsd": 0.205632,
  "slippageUsd": 0.256,
  "entryFeesUsd": 0.0442986,
  "exitFeesUsd": 0.0442794,
  "builderFeesUsd": 0.08484,
  "totalCostUsd": 0.429418,
  "netExpectedPnlUsd": -0.223786,
  "ifBasisClosesPnlUsd": 0.196214,
  "breakevenHours": 100.23762838,
  "legs": [
    {
      "venue": "hyperliquid",
      "symbol": "ETH",
      "kind": "perp",
      "side": "sell",
      "quantity": "0.42",
      "unitBase": "1",
      "lotBase": "0.001",
      "tick": "0.01",
      "limit": "100.8",
      "mid": 101,
      "entryVwap": 100.84761905,
      "exitVwap": 101.15238095,
      "entrySlippageUsd": 0.064,
      "exitSlippageUsd": 0.064,
      "fundingRate": 0.0002,
      "intervalHours": 1,
      "hourlyRate": 0.0002,
      "feeBps": 4.5
    },
    {
      "venue": "binance",
      "symbol": "ETHUSDT",
      "kind": "perp",
      "side": "buy",
      "quantity": "0.42",
      "unitBase": "1",
      "lotBase": "0.01",
      "tick": "0.1",
      "limit": "100.2",
      "mid": 100,
      "entryVwap": 100.15238095,
      "exitVwap": 99.84761905,
      "entrySlippageUsd": 0.064,
      "exitSlippageUsd": 0.064,
      "fundingRate": 0.0004,
      "intervalHours": 4,
      "hourlyRate": 0.0001,
      "feeBps": 6
    }
  ]
}
Mocked http
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48}}}
{
  "dryRun": true,
  "baseSize": "0.42",
  "commonLot": "0.01",
  "grossUsd": "84.504",
  "hours": 48,
  "basisBps": 100,
  "hourlyFundingUsd": 0.004284,
  "expectedFundingUsd": 0.205632,
  "slippageUsd": 0.256,
  "entryFeesUsd": 0.0442986,
  "exitFeesUsd": 0.0442794,
  "builderFeesUsd": 0.08484,
  "totalCostUsd": 0.429418,
  "netExpectedPnlUsd": -0.223786,
  "ifBasisClosesPnlUsd": 0.196214,
  "breakevenHours": 100.23762838,
  "legs": [
    {
      "venue": "hyperliquid",
      "symbol": "ETH",
      "kind": "perp",
      "side": "sell",
      "quantity": "0.42",
      "unitBase": "1",
      "lotBase": "0.001",
      "tick": "0.01",
      "limit": "100.8",
      "mid": 101,
      "entryVwap": 100.84761905,
      "exitVwap": 101.15238095,
      "entrySlippageUsd": 0.064,
      "exitSlippageUsd": 0.064,
      "fundingRate": 0.0002,
      "intervalHours": 1,
      "hourlyRate": 0.0002,
      "feeBps": 4.5
    },
    {
      "venue": "binance",
      "symbol": "ETHUSDT",
      "kind": "perp",
      "side": "buy",
      "quantity": "0.42",
      "unitBase": "1",
      "lotBase": "0.01",
      "tick": "0.1",
      "limit": "100.2",
      "mid": 100,
      "entryVwap": 100.15238095,
      "exitVwap": 99.84761905,
      "entrySlippageUsd": 0.064,
      "exitSlippageUsd": 0.064,
      "fundingRate": 0.0004,
      "intervalHours": 4,
      "hourlyRate": 0.0001,
      "feeBps": 6
    }
  ]
}
~~~
