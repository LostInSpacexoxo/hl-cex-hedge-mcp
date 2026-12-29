# hl-cex-hedge-mcp

**Live trading disclosure** — `@siebly/hyperliquid-api` **1.2.0** uses referral code **SIEBLY** and a **0.1% builder-fee approval**. On a trading action the SDK can submit a referral and, for an eligible signer, a fee approval. Approval can persist beyond the session. The model includes 0.1% of each Hyperliquid fill on both entry and exit, in addition to taker fees. Review this before enabling `--live`.

This Node.js 20+ ESM server compares Hyperliquid perpetuals with linear perpetuals and spot on seven CEXs. It starts on stdio with no credentials and simulates writes by default.

## Install from GitHub

Run directly from [GitHub](https://github.com/LostInSpacexoxo/hl-cex-hedge-mcp) with Node.js 20+ and Git. The Git install uses `prepare` to compile TypeScript.

```sh
npx -y github:LostInSpacexoxo/hl-cex-hedge-mcp --help
```

Or clone and build:

```sh
git clone https://github.com/LostInSpacexoxo/hl-cex-hedge-mcp.git
cd hl-cex-hedge-mcp
npm ci
node dist/cli.js
```

During package verification, the installed CLI printed this help:

```text
hl-cex-hedge-mcp [--http --port 3000] [--live] [--help]
Default stdio, simulation only. HTTP listens on 127.0.0.1 at /mcp.
```

## Connect an MCP client

Use one of these stdio configurations. Keep credentials out of configuration files and prompts.

**Claude Code**

```sh
claude mcp add --transport stdio hl-cex-hedge -- npx -y github:LostInSpacexoxo/hl-cex-hedge-mcp
```

**Claude Desktop** — merge into `claude_desktop_config.json`.

```json
{
  "mcpServers": {
    "hl-cex-hedge": {
      "command": "npx",
      "args": ["-y", "github:LostInSpacexoxo/hl-cex-hedge-mcp"]
    }
  }
}
```

**Cursor** — use `.cursor/mcp.json`.

```json
{
  "mcpServers": {
    "hl-cex-hedge": {
      "command": "npx",
      "args": ["-y", "github:LostInSpacexoxo/hl-cex-hedge-mcp"]
    }
  }
}
```

**Codex** — merge into `config.toml`.

```toml
[mcp_servers.hl-cex-hedge]
command = "npx"
args = ["-y", "github:LostInSpacexoxo/hl-cex-hedge-mcp"]
```

**Streamable HTTP**

```sh
npx -y github:LostInSpacexoxo/hl-cex-hedge-mcp --http --port 3000
```

Point the client at `http://127.0.0.1:3000/mcp`. The stateless transport accepts JSON POSTs and returns JSON responses. It rejects foreign hosts and cross-origin browser requests. Use the bound port with host `127.0.0.1` or `localhost`. No separate SSE stream is needed. All clients on this listener share the same in-memory order ledger. **Any process with loopback access can call the tools.** Keep the listener private, especially in live mode. Use stdio on shared machines. Send SIGINT or SIGTERM to stop the server. Stdio also exits on EOF. Diagnostics go to stderr.

## Tools

| Tool | Purpose |
| --- | --- |
| `list_supported_exchanges` | Read local capabilities, limits and startup mode. |
| `scan_hedge_opportunities` | Rank both perp directions and long-spot pairs by net expected USD PnL. Check the separate failures array. |
| `calculate_hedge_breakeven` | Price one direction over the requested holding period. |
| `plan_hedge` | Return matched sizes, native order quantities and IOC limit prices within the gross cap. |
| `execute_hedge` | Reprice, then simulate or submit two concurrent immediate-or-cancel limits. |
| `get_hedge_status` | Reconcile tracked acknowledgements by server-issued `hedgeId`. |
| `cancel_hedge_orders` | Preview or cancel only outstanding orders for that `hedgeId`. |

For a scan, supply an uppercase native `coin` such as `ETH` or `BTC` and positive `baseSize` in coins. Optionally select `exchanges` and `kind` (`both`, `perp`, or `spot`). The single-pair tools require `exchange` and default to `kind: "perp"`, `hlSide: "sell"`. Set `hlSide` to `buy` to short the CEX perp. Spot requires buying the CEX leg. A scan or calculation can model larger sizes than the execution limit.

### Reading a quote

- Funding rates are decimal fractions per interval. Short income is positive for positive rates. Multiply each signed hourly rate by the matched size, local midpoint and `hours` (default 24). A spot leg contributes zero. The estimate prorates funding continuously and assumes unchanged rates and equal USD, USDC and USDT values. Actual settlement boundaries, FX, margin, borrowing and liquidation costs can change outcomes.
- The planner takes the least common multiple of the two base lot increments, rounds down, and checks minimums, price grids and visible depth. It walks asks to buy and bids to sell. The last consumed price becomes the IOC limit. The current opposite book models the exit. Slippage includes the half-spread and deeper levels, measured from each midpoint.
- `hlFeeBps` defaults to 4.5. `cexFeeBps` defaults to 6 for perps and 10 for spot. These are configurable assumptions. Use your actual taker tier in basis points. Fees use walked notionals. The Hyperliquid builder cost is separate and fixed.
- `basisBps` is 10,000 times the Hyperliquid midpoint premium divided by the CEX midpoint. `netExpectedPnlUsd` subtracts round-trip costs from funding with unchanged basis. `ifBasisClosesPnlUsd` additionally applies the signed initial spread under a full convergence assumption. `breakevenHours` divides round-trip costs by positive hourly income and is null otherwise.
- Decimal strings preserve order sizes, grids and prices. Displayed USD estimates round to eight decimal places. Positive residuals are long. Confirmed fills measure gross traded base before fees paid in base.

## Execution boundaries

Both write tools require **all** of `--live`, `dryRun: false`, `confirmLive: true` and environment credentials for a live operation. Inconsistent flags are refused. No tool accepts private keys or API credentials. Supply only the required variables through the server process environment.

| Venue | Environment variables |
| --- | --- |
| Hyperliquid | `HYPERLIQUID_PRIVATE_KEY`, optional `HYPERLIQUID_ACCOUNT_ADDRESS` for account resolution |
| Binance | `BINANCE_API_KEY`, `BINANCE_API_SECRET` |
| Bybit | `BYBIT_API_KEY`, `BYBIT_API_SECRET` |
| OKX | `OKX_API_KEY`, `OKX_API_SECRET`, `OKX_PASSPHRASE` |
| Bitget | `BITGET_API_KEY`, `BITGET_API_SECRET`, `BITGET_PASSPHRASE` |
| Gate.io | `GATEIO_API_KEY`, `GATEIO_API_SECRET` |
| KuCoin | `KUCOIN_API_KEY`, `KUCOIN_API_SECRET`, `KUCOIN_PASSPHRASE` |
| Kraken | `KRAKEN_API_KEY`, `KRAKEN_API_SECRET` for the chosen spot or derivatives account |

Use trade-only permissions and the appropriate account mode. Perp orders assume one-way positions, with cross margin on OKX and Bitget and leverage 1 on KuCoin. The server does not check balances, change account settings or automatically close positions. A quote can move or one venue can reject a leg.

Each live invocation reserves **two orders and at most $100 aggregate planned gross**. Gross uses the greater of midpoint and limit on each leg. This bounds submitted size at those prices. A better sell fill can have higher realized dollar value. Concurrent execution is refused during pricing, submission and reconciliation. The reservation and history are per server process. Separate processes and sequential trades can accumulate exposure.

The server checks acknowledgements, attempts cancellation of remaining acknowledged orders and reconciles again. A failed submission with no trustworthy acknowledgement stays unknown. No blind retries or compensating orders are sent. If `needsReview` is true, inspect the venues. `residualBase: null` means the net is uncertain, and `confirmedNetBase` covers only known fills. Unknown orders block new submissions. Keep the process running for status checks. The last 500 hedges are held in memory. Restarting loses ownership records and reservations. Reconcile accounts externally before restarting or trading again.

## Reproduce a hedge calculation

From the repository, run the following offline experiment.

```sh
npm ci --ignore-scripts
npm run build
node scripts/examples.mjs
```

**Mocked exchange data, actual MCP output.** The HTTP request below follows initialization and tool discovery. The response shows `result.structuredContent`. The experiment also prints the stdio calculation and plan, captured in the [test report](docs/test-report.md).

~~~json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48}}}
~~~

~~~json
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

The requested 0.42349 ETH rounds down to 0.42. Each opening order consumes two levels. The short earns 0.02% hourly and the long pays 0.04% every four hours. Over 48 hours, $0.205632 in funding falls short of $0.429418 in costs. The 100 bps premium only becomes an additional gain in the convergence scenario.

## Recorded MCP sessions

Recorded on 2026-12-29 by sending raw JSON-RPC to the built server. `>` is the request and `<` is the response. Full session records are in the [test report](docs/test-report.md).

**stdio, live public data, no credentials.** Both transports discovered seven tools. The read tools are annotated read-only; `execute_hedge` and `cancel_hedge_orders` are annotated as write operations.

```text
> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw-jsonrpc","version":"1"}}}
< {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"hl-cex-hedge-mcp","version":"0.1.0"},"instructions":"Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. Always review matched size, cost assumptions and residuals. Simulation only."},"jsonrpc":"2.0","id":1}
> {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"scan_hedge_opportunities","arguments":{"coin":"ETH","baseSize":0.02,"hours":24,"exchanges":["binance","bybit","okx","gateio"],"kind":"both"}}}
```

The scan returned 12 opportunities and `failures: []`.

| Venue | Market | Symbol | Mid | Funding rate | Interval hours |
| --- | --- | --- | ---: | ---: | ---: |
| hyperliquid | perp | ETH | 1542.55 | 0.0000103054 | 1 |
| okx | perp | ETH-USDT-SWAP | 1542.415 | 0.0000396493153491 | 8 |
| binance | perp | ETHUSDT | 1542.585 | 0.00007073 | 8 |
| gateio | perp | ETH_USDT | 1542.675 | 0.0000729 | 8 |
| bybit | perp | ETHUSDT | 1542.545 | 0.00007811 | 8 |
| okx | spot | ETH-USDT | 1543.155 | 0 | n/a |
| gateio | spot | ETH_USDT | 1543.215 | 0 | n/a |
| binance | spot | ETHUSDT | 1543.255 | 0 | n/a |
| bybit | spot | ETHUSDT | 1543.335 | 0 | n/a |

```text
> {"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.02,"hours":24}}}
< {"result":{"content":[{"type":"text","text":"{\"dryRun\":true,\"baseSize\":\"0.02\",\"commonLot\":\"0.001\",\"grossUsd\":\"61.7054\",\"hours\":24,\"basisBps\":-1.06954298,\"hourlyFundingUsd\":0.00004133,\"expectedFundingUsd\":0.0009918,\"slippageUsd\":0.0022,\"entryFeesUsd\":0.03239514,\"exitFeesUsd\":0.03239592,\"builderFeesUsd\":0.061702,\"totalCostUsd\":0.12869306,\"netExpectedPnlUsd\":-0.12770126,\"ifBasisClosesPnlUsd\":-0.13100126,\"breakevenHours\":3114.16610234,\"legs\":[{\"venue\":\"hyperliquid\",\"symbol\":\"ETH\",\"kind\":\"perp\",\"side\":\"sell\",\"quantity\":\"0.02\",\"unitBase\":\"1\",\"lotBase\":\"0.0001\",\"tick\":\"0.1\",\"limit\":\"1542.5\",\"mid\":1542.55,\"entryVwap\":1542.5,\"exitVwap\":1542.6,\"entrySlippageUsd\":0.001,\"exitSlippageUsd\":0.001,\"fundingRate\":0.0000101817,\"intervalHours\":1,\"hourlyRate\":0.0000101817,\"feeBps\":4.5},{\"venue\":\"binance\",\"symbol\":\"ETHUSDT\",\"kind\":\"perp\",\"side\":\"buy\",\"quantity\":\"0.02\",\"unitBase\":\"1\",\"lotBase\":\"0.001\",\"tick\":\"0.01\",\"limit\":\"1542.72\",\"mid\":1542.715,\"entryVwap\":1542.72,\"exitVwap\":1542.71,\"entrySlippageUsd\":0.0001,\"exitSlippageUsd\":0.0001,\"fundingRate\":0.00007073,\"intervalHours\":8,\"hourlyRate\":0.00000884125,\"feeBps\":6}]}"}],"structuredContent":{"dryRun":true,"baseSize":"0.02","commonLot":"0.001","grossUsd":"61.7054","hours":24,"basisBps":-1.06954298,"hourlyFundingUsd":0.00004133,"expectedFundingUsd":0.0009918,"slippageUsd":0.0022,"entryFeesUsd":0.03239514,"exitFeesUsd":0.03239592,"builderFeesUsd":0.061702,"totalCostUsd":0.12869306,"netExpectedPnlUsd":-0.12770126,"ifBasisClosesPnlUsd":-0.13100126,"breakevenHours":3114.16610234,"legs":[{"venue":"hyperliquid","symbol":"ETH","kind":"perp","side":"sell","quantity":"0.02","unitBase":"1","lotBase":"0.0001","tick":"0.1","limit":"1542.5","mid":1542.55,"entryVwap":1542.5,"exitVwap":1542.6,"entrySlippageUsd":0.001,"exitSlippageUsd":0.001,"fundingRate":0.0000101817,"intervalHours":1,"hourlyRate":0.0000101817,"feeBps":4.5},{"venue":"binance","symbol":"ETHUSDT","kind":"perp","side":"buy","quantity":"0.02","unitBase":"1","lotBase":"0.001","tick":"0.01","limit":"1542.72","mid":1542.715,"entryVwap":1542.72,"exitVwap":1542.71,"entrySlippageUsd":0.0001,"exitSlippageUsd":0.0001,"fundingRate":0.00007073,"intervalHours":8,"hourlyRate":0.00000884125,"feeBps":6}]}},"jsonrpc":"2.0","id":6}
> {"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.02,"hours":24,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":9}
> {"jsonrpc":"2.0","id":12,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"eth-usd","exchange":"binance","baseSize":0.02,"hours":24}}}
< {"result":{"content":[{"type":"text","text":"Invalid arguments. Check tool schema and omit credentials."}],"isError":true},"jsonrpc":"2.0","id":12}
```

Closing stdin ended the stdio server with exit code 0.

**Streamable HTTP, live public data.** The HTTP scan returned 12 opportunities for Bitget, KuCoin, Kraken and Gate.io, with no failures.

```text
> {"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"ETH","exchange":"bitget","baseSize":0.02,"hours":24}}}
Response fields: {"dryRun":true,"baseSize":"0.02","commonLot":"0.01","grossUsd":"61.7292","hours":24,"basisBps":-1.00433809,"hourlyFundingUsd":0.00014442,"expectedFundingUsd":0.00346605,"slippageUsd":0.0022,"entryFeesUsd":0.03240762,"exitFeesUsd":0.0324084,"builderFeesUsd":0.061726,"totalCostUsd":0.12874202,"netExpectedPnlUsd":-0.12527597,"ifBasisClosesPnlUsd":-0.12837597,"breakevenHours":891.44976864,"legs":[{"venue":"hyperliquid","symbol":"ETH","kind":"perp","side":"sell","quantity":"0.02","limit":"1543.1","mid":1543.15},{"venue":"bitget","symbol":"ETHUSDT","kind":"perp","side":"buy","quantity":"0.02","limit":"1543.31","mid":1543.305}]}
```

```text
> {"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.02,"hours":24,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":9}
```

A POST with `Origin: https://evil.example` returned HTTP 403, and a POST with `Host: evil.example` returned HTTP 403. SIGTERM stopped the HTTP server with exit code 0.

**Mocked `--live` submission.** These separate sessions used local mocked exchanges and disposable fake credentials. No real orders were sent.

```text
> {"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"{\"dryRun\":false,\"hedgeId\":\"b86942ec-a435-488e-9662-73710b818907\",\"baseSize\":\"0.42\",\"grossUsd\":\"84.504\",\"orders\":[{\"venue\":\"hyperliquid\",\"symbol\":\"ETH\",\"side\":\"sell\",\"orderId\":\"321\",\"state\":\"closed\",\"confirmedBase\":\"0.42\"},{\"venue\":\"binance\",\"symbol\":\"ETHUSDT\",\"side\":\"buy\",\"orderId\":\"123\",\"state\":\"closed\",\"confirmedBase\":\"0.2\"}],\"confirmedNetBase\":\"-0.22\",\"residualBase\":\"-0.22\",\"needsReview\":true}"}],"structuredContent":{"dryRun":false,"hedgeId":"b86942ec-a435-488e-9662-73710b818907","baseSize":"0.42","grossUsd":"84.504","orders":[{"venue":"hyperliquid","symbol":"ETH","side":"sell","orderId":"321","state":"closed","confirmedBase":"0.42"},{"venue":"binance","symbol":"ETHUSDT","side":"buy","orderId":"123","state":"closed","confirmedBase":"0.2"}],"confirmedNetBase":"-0.22","residualBase":"-0.22","needsReview":true}},"jsonrpc":"2.0","id":5}
> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":1,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Two orders and $100 gross maximum"}],"isError":true},"jsonrpc":"2.0","id":3}
> {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Execution pending or unknown. Reconcile before another submission."}],"isError":true},"jsonrpc":"2.0","id":4}
```

The captured signed requests retained Binance's SDK client order prefix `x-AmC1cKnh`, Hyperliquid's `SIEBLY` referral and its builder field with fee 100. A second concurrent submission was refused, and an unknown order outcome blocked further submissions. Without `--live`, even a server supplied with fake credentials sent no signed requests. With `--live` and missing credentials, submission was refused.

## Exchange SDKs

The server uses the Siebly SDKs for typed REST methods, contract and order fields, authenticated request signing, and their built-in referral and broker attribution. The SDKs also offer reconnecting WebSocket clients. This release takes on-demand REST snapshots and keeps no exchange stream open. Hyperliquid resolves native coin names. CEX symbols and contract multipliers are translated before comparing quantities.

| Venue | npm | Source | Funding interval input |
| --- | --- | --- | --- |
| Hyperliquid | [@siebly/hyperliquid-api 1.2.0](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [GitHub](https://github.com/sieblyio/hyperliquid-api) | Hourly native perps |
| Binance | [binance 3.9.0](https://www.npmjs.com/package/binance) | [GitHub](https://github.com/sieblyio/binance) | USD-M funding adjustments, otherwise eight hours |
| Bybit | [bybit-api 4.10.2](https://www.npmjs.com/package/bybit-api) | [GitHub](https://github.com/sieblyio/bybit-api) | Instrument minutes |
| OKX | [okx-api 3.4.0](https://www.npmjs.com/package/okx-api) | [GitHub](https://github.com/sieblyio/okx-api) | Difference between scheduled funding times |
| Bitget | [bitget-api 3.4.1](https://www.npmjs.com/package/bitget-api) | [GitHub](https://github.com/sieblyio/bitget-api) | Current funding interval or contract hours |
| Gate.io | [gateio-api 1.9.0](https://www.npmjs.com/package/gateio-api) | [GitHub](https://github.com/sieblyio/gateio-api) | Contract seconds |
| KuCoin | [kucoin-api 2.8.1](https://www.npmjs.com/package/kucoin-api) | [GitHub](https://github.com/sieblyio/kucoin-api) | Current contract granularity in milliseconds |
| Kraken | [@siebly/kraken-api 1.3.1](https://www.npmjs.com/package/@siebly/kraken-api) | [GitHub](https://github.com/sieblyio/kraken-api) | Hourly PF contracts, relative rate or absolute rate divided by mark |

CEXs use USDT pairs except Kraken USD markets. BTC maps to XBT on KuCoin futures and Kraken. A coin must have the corresponding listing on each venue. Unsupported markets and insufficient depth appear in scan failures.

## Verification

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
```

Offline exchange tests intercept the real SDKs and use ephemeral fake credentials. Package verification installs a tarball in a temporary directory, tests the ESM export and CLI, and initializes an MCP client. The separate public probe exits nonzero without opt-in. Where public exchange API access is permitted, `RUN_LIVE_TESTS=1 npm run test:live` checks ETH books, rules and funding over both transports without forwarding credentials or enabling live orders. Any missing venue fails the run. See [test results and limitations](docs/test-report.md).

[MIT license](LICENSE)
