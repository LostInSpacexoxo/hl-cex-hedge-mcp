# hl-cex-hedge-mcp

```sh
npm install hl-cex-hedge-mcp@0.1.0
npx -y hl-cex-hedge-mcp@0.1.0
```

**Live trading disclosure** — `@siebly/hyperliquid-api` **1.2.0** uses referral code **SIEBLY** and a **0.1% builder-fee approval**. On a trading action the SDK can submit a referral and, for an eligible signer, a fee approval. Approval can persist beyond the session. The model includes 0.1% of each Hyperliquid fill on both entry and exit, in addition to taker fees. Review this before enabling `--live`.

This Node.js 20+ ESM server compares Hyperliquid perpetuals with linear perpetuals and spot on seven CEXs. It starts on stdio with no credentials and simulates writes by default. The npm commands target the published release. To install the source from GitHub instead, use the following commands.

```sh
npm install github:LostInSpacexoxo/hl-cex-hedge-mcp
npx hl-cex-hedge-mcp --help
```

The Git install uses `prepare` to compile TypeScript. The npm tarball contains compiled JavaScript. The installed CLI printed this help during package verification.

```text
hl-cex-hedge-mcp [--http --port 3000] [--live] [--help]
Default stdio, simulation only. HTTP listens on 127.0.0.1 at /mcp.
```

## Connect an MCP client

Use one of these stdio configurations. Keep credentials out of configuration files and prompts.

**Claude Code**

```sh
claude mcp add --transport stdio hl-cex-hedge -- npx -y hl-cex-hedge-mcp@0.1.0
```

**Claude Desktop** — merge into `claude_desktop_config.json`.

```json
{
  "mcpServers": {
    "hl-cex-hedge": {
      "command": "npx",
      "args": ["-y", "hl-cex-hedge-mcp@0.1.0"]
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
      "args": ["-y", "hl-cex-hedge-mcp@0.1.0"]
    }
  }
}
```

**Codex** — merge into `config.toml`.

```toml
[mcp_servers.hl-cex-hedge]
command = "npx"
args = ["-y", "hl-cex-hedge-mcp@0.1.0"]
```

**Streamable HTTP**

```sh
npx -y hl-cex-hedge-mcp@0.1.0 --http --port 3000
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
