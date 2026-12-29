# Verification — 2026-12-29

Fresh `npm ci`, build, typecheck and lint passed. Offline tests: 39 passed, zero failed or skipped, including signed broker and referral attribution for Hyperliquid and all seven CEXs on perpetual and spot markets. Package verification passed: 18 files, temporary installation, CLI help, ESM import, MCP initialization and seven tools.

Live keyless public-data check (`RUN_LIVE_TESTS=1 npm run test:live`): 16/16 venue checks passed, eight venues over stdio and eight over Streamable HTTP.

```text
stdio hyperliquid PASS ETH 1542.85
stdio binance PASS ETHUSDT 1542.855
stdio bybit PASS ETHUSDT 1542.725
stdio okx PASS ETH-USDT-SWAP 1542.685
stdio bitget PASS ETHUSDT 1542.865
stdio gateio PASS ETH_USDT 1542.805
stdio kucoin PASS ETHUSDTM 1544.255
stdio kraken PASS PF_ETHUSD 1541.85
http hyperliquid PASS ETH 1542.85
http binance PASS ETHUSDT 1542.845
http bybit PASS ETHUSDT 1542.845
http okx PASS ETH-USDT-SWAP 1542.705
http bitget PASS ETHUSDT 1542.885
http gateio PASS ETH_USDT 1543.055
http kucoin PASS ETHUSDTM 1544.495
http kraken PASS PF_ETHUSD 1541.95
```

Gate.io futures return truncated integer sizes unless the request includes `X-Gate-Size-Decimal: 1`. The server adds that header through the Siebly SDK's request configuration while retaining the SDK's signing and broker headers.

## Raw JSON-RPC sessions

The built server was started separately on each transport with no real credentials. The default sessions below read live public market data. Mocked sessions intercept all exchange requests locally and use disposable fake credentials; no real orders were sent. `>` denotes a request and `<` a response. Large scan and hedge-plan responses outside the README are summarized below; the tool-list response is reduced to names and annotations.

### stdio

```text
> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw-jsonrpc","version":"1"}}}
< {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"hl-cex-hedge-mcp","version":"0.1.0"},"instructions":"Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. Always review matched size, cost assumptions and residuals. Simulation only."},"jsonrpc":"2.0","id":1}
> {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
Tools and annotations: [{"name":"list_supported_exchanges","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"scan_hedge_opportunities","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"calculate_hedge_breakeven","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"plan_hedge","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"execute_hedge","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":false,"openWorldHint":true}},{"name":"get_hedge_status","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"cancel_hedge_orders","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":true,"openWorldHint":true}}]
> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"list_supported_exchanges","arguments":{}}}
< {"result":{"content":[{"type":"text","text":"{\"hyperliquid\":[\"perp\"],\"exchanges\":[\"binance\",\"bybit\",\"okx\",\"bitget\",\"gateio\",\"kucoin\",\"kraken\"],\"cexMarkets\":[\"perp\",\"spot\"],\"maxGrossUsd\":100,\"maxOrders\":2,\"live\":false}"}],"structuredContent":{"hyperliquid":["perp"],"exchanges":["binance","bybit","okx","bitget","gateio","kucoin","kraken"],"cexMarkets":["perp","spot"],"maxGrossUsd":100,"maxOrders":2,"live":false}},"jsonrpc":"2.0","id":3}
> {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"scan_hedge_opportunities","arguments":{"coin":"ETH","baseSize":0.02,"hours":24,"exchanges":["binance","bybit","okx","gateio"],"kind":"both"}}}
Response summary: 12 opportunities; failures: []
```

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
> {"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"calculate_hedge_breakeven","arguments":{"coin":"ETH","exchange":"bybit","baseSize":0.02,"hours":24}}}
Response summary: {"baseSize":"0.02","commonLot":"0.01","grossUsd":"61.7042","hours":24,"basisBps":0.61586135,"hourlyFundingUsd":0.00001363,"expectedFundingUsd":0.00032718,"slippageUsd":0.0022,"entryFeesUsd":0.03239412,"exitFeesUsd":0.0323949,"builderFeesUsd":0.061706,"totalCostUsd":0.12869502,"netExpectedPnlUsd":-0.12836784,"ifBasisClosesPnlUsd":-0.12646784,"breakevenHours":9440.35292148,"legs":[{"venue":"hyperliquid","symbol":"ETH","kind":"perp","side":"sell","quantity":"0.02","limit":"1542.6","mid":1542.65},{"venue":"bybit","symbol":"ETHUSDT","kind":"perp","side":"buy","quantity":"0.02","limit":"1542.56","mid":1542.555}]}
> {"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.02,"hours":24}}}
Response summary: {"dryRun":true,"baseSize":"0.02","commonLot":"0.001","grossUsd":"61.7054","hours":24,"basisBps":-1.06954298,"hourlyFundingUsd":0.00004133,"expectedFundingUsd":0.0009918,"slippageUsd":0.0022,"entryFeesUsd":0.03239514,"exitFeesUsd":0.03239592,"builderFeesUsd":0.061702,"totalCostUsd":0.12869306,"netExpectedPnlUsd":-0.12770126,"ifBasisClosesPnlUsd":-0.13100126,"breakevenHours":3114.16610234,"legs":[{"venue":"hyperliquid","symbol":"ETH","kind":"perp","side":"sell","quantity":"0.02","limit":"1542.5","mid":1542.55},{"venue":"binance","symbol":"ETHUSDT","kind":"perp","side":"buy","quantity":"0.02","limit":"1542.72","mid":1542.715}]}
> {"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"ETH","exchange":"gateio","kind":"spot","baseSize":0.02}}}
Response summary: {"dryRun":true,"baseSize":"0.02","commonLot":"0.0001","grossUsd":"61.7294","hours":24,"basisBps":-1.06912717,"hourlyFundingUsd":0.00031424,"expectedFundingUsd":0.00754171,"slippageUsd":0.0022,"entryFeesUsd":0.0447543,"exitFeesUsd":0.044755,"builderFeesUsd":0.061726,"totalCostUsd":0.1534353,"netExpectedPnlUsd":-0.14589359,"ifBasisClosesPnlUsd":-0.14919359,"breakevenHours":488.27765639,"legs":[{"venue":"hyperliquid","symbol":"ETH","kind":"perp","side":"sell","quantity":"0.02","limit":"1543.1","mid":1543.15},{"venue":"gateio","symbol":"ETH_USDT","kind":"spot","side":"buy","quantity":"0.02","limit":"1543.32","mid":1543.315}]}
> {"jsonrpc":"2.0","id":8,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"okx","baseSize":0.02,"hours":24,"hlSide":"buy"}}}
Response summary: {"dryRun":true,"baseSize":"0.02","commonLot":"0.001","grossUsd":"61.7267","hours":24,"basisBps":0.09720472,"hourlyFundingUsd":-0.00016128,"expectedFundingUsd":-0.00387065,"slippageUsd":0.0022,"entryFeesUsd":0.03240636,"exitFeesUsd":0.03240558,"builderFeesUsd":0.061726,"totalCostUsd":0.12873794,"netExpectedPnlUsd":-0.13260859,"ifBasisClosesPnlUsd":-0.13290859,"breakevenHours":null,"legs":[{"venue":"hyperliquid","symbol":"ETH","kind":"perp","side":"buy","quantity":"0.02","limit":"1543.2","mid":1543.15},{"venue":"okx","symbol":"ETH-USDT-SWAP","kind":"perp","side":"sell","quantity":"0.2","limit":"1543.13","mid":1543.135}]}
> {"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.02,"hours":24,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":9}
> {"jsonrpc":"2.0","id":10,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.02,"hours":24,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":10}
> {"jsonrpc":"2.0","id":11,"method":"tools/call","params":{"name":"cancel_hedge_orders","arguments":{"hedgeId":"1f7613e4-1e19-4c18-9afb-c9bf5abe9d98","dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":11}
> {"jsonrpc":"2.0","id":12,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"eth-usd","exchange":"binance","baseSize":0.02,"hours":24}}}
< {"result":{"content":[{"type":"text","text":"Invalid arguments. Check tool schema and omit credentials."}],"isError":true},"jsonrpc":"2.0","id":12}
> {"jsonrpc":"2.0","id":13,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":-1,"hours":24}}}
< {"result":{"content":[{"type":"text","text":"Invalid arguments. Check tool schema and omit credentials."}],"isError":true},"jsonrpc":"2.0","id":13}
> {"jsonrpc":"2.0","id":14,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":1,"hours":24}}}
< {"result":{"content":[{"type":"text","text":"Two orders and $100 gross maximum"}],"isError":true},"jsonrpc":"2.0","id":14}
> {"jsonrpc":"2.0","id":15,"method":"tools/call","params":{"name":"nonexistent_tool","arguments":{}}}
< {"jsonrpc":"2.0","id":15,"error":{"code":-32601,"message":"MCP error -32601: Unknown tool"}}
```

- Closed stdin: exit code 0, signal null.

### http

```text
> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw-jsonrpc","version":"1"}}}
< {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"hl-cex-hedge-mcp","version":"0.1.0"},"instructions":"Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. Always review matched size, cost assumptions and residuals. Simulation only."},"jsonrpc":"2.0","id":1}
> {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
Tools and annotations: [{"name":"list_supported_exchanges","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"scan_hedge_opportunities","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"calculate_hedge_breakeven","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"plan_hedge","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"execute_hedge","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":false,"openWorldHint":true}},{"name":"get_hedge_status","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"cancel_hedge_orders","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":true,"openWorldHint":true}}]
> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"list_supported_exchanges","arguments":{}}}
< {"result":{"content":[{"type":"text","text":"{\"hyperliquid\":[\"perp\"],\"exchanges\":[\"binance\",\"bybit\",\"okx\",\"bitget\",\"gateio\",\"kucoin\",\"kraken\"],\"cexMarkets\":[\"perp\",\"spot\"],\"maxGrossUsd\":100,\"maxOrders\":2,\"live\":false}"}],"structuredContent":{"hyperliquid":["perp"],"exchanges":["binance","bybit","okx","bitget","gateio","kucoin","kraken"],"cexMarkets":["perp","spot"],"maxGrossUsd":100,"maxOrders":2,"live":false}},"jsonrpc":"2.0","id":3}
> {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"scan_hedge_opportunities","arguments":{"coin":"ETH","baseSize":0.02,"hours":24,"exchanges":["bitget","kucoin","kraken","gateio"],"kind":"both"}}}
Response summary: 12 opportunities; failures: []
```

| Venue | Market | Symbol | Mid | Funding rate | Interval hours |
| --- | --- | --- | ---: | ---: | ---: |
| hyperliquid | perp | ETH | 1543.15 | 0.0000101931 | 1 |
| bitget | perp | ETHUSDT | 1543.305 | 0.000044 | 8 |
| kucoin | perp | ETHUSDTM | 1544.735 | 0.0001 | 8 |
| kraken | perp | PF_ETHUSD | 1542.35 | 0.000006206320833333 | 1 |
| gateio | perp | ETH_USDT | 1543.205 | 0.0000729 | 8 |
| bitget | spot | ETHUSDT | 1543.905 | 0 | n/a |
| gateio | spot | ETH_USDT | 1543.935 | 0 | n/a |
| kucoin | spot | ETH-USDT | 1544.705 | 0 | n/a |
| kraken | spot | ETHUSD | 1542.435 | 0 | n/a |

```text
> {"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"calculate_hedge_breakeven","arguments":{"coin":"ETH","exchange":"kucoin","baseSize":0.02,"hours":24}}}
Response summary: {"baseSize":"0.02","commonLot":"0.01","grossUsd":"61.7578","hours":24,"basisBps":-10.2606596,"hourlyFundingUsd":-0.00007159,"expectedFundingUsd":-0.00171826,"slippageUsd":0.0022,"entryFeesUsd":0.03242478,"exitFeesUsd":0.03242556,"builderFeesUsd":0.061726,"totalCostUsd":0.12877634,"netExpectedPnlUsd":-0.1304946,"ifBasisClosesPnlUsd":-0.1621946,"breakevenHours":null,"legs":[{"venue":"hyperliquid","symbol":"ETH","kind":"perp","side":"sell","quantity":"0.02","limit":"1543.1","mid":1543.15},{"venue":"kucoin","symbol":"ETHUSDTM","kind":"perp","side":"buy","quantity":"2","limit":"1544.74","mid":1544.735}]}
> {"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"ETH","exchange":"bitget","baseSize":0.02,"hours":24}}}
Response summary: {"dryRun":true,"baseSize":"0.02","commonLot":"0.01","grossUsd":"61.7292","hours":24,"basisBps":-1.00433809,"hourlyFundingUsd":0.00014442,"expectedFundingUsd":0.00346605,"slippageUsd":0.0022,"entryFeesUsd":0.03240762,"exitFeesUsd":0.0324084,"builderFeesUsd":0.061726,"totalCostUsd":0.12874202,"netExpectedPnlUsd":-0.12527597,"ifBasisClosesPnlUsd":-0.12837597,"breakevenHours":891.44976864,"legs":[{"venue":"hyperliquid","symbol":"ETH","kind":"perp","side":"sell","quantity":"0.02","limit":"1543.1","mid":1543.15},{"venue":"bitget","symbol":"ETHUSDT","kind":"perp","side":"buy","quantity":"0.02","limit":"1543.31","mid":1543.305}]}
> {"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"ETH","exchange":"gateio","kind":"spot","baseSize":0.02}}}
Response summary: {"dryRun":true,"baseSize":"0.02","commonLot":"0.0001","grossUsd":"61.7318","hours":24,"basisBps":-5.73284923,"hourlyFundingUsd":0.00031412,"expectedFundingUsd":0.00753891,"slippageUsd":0.0022,"entryFeesUsd":0.04476,"exitFeesUsd":0.0447607,"builderFeesUsd":0.061714,"totalCostUsd":0.1534347,"netExpectedPnlUsd":-0.14589579,"ifBasisClosesPnlUsd":-0.16359579,"breakevenHours":488.45704318,"legs":[{"venue":"hyperliquid","symbol":"ETH","kind":"perp","side":"sell","quantity":"0.02","limit":"1542.8","mid":1542.85},{"venue":"gateio","symbol":"ETH_USDT","kind":"spot","side":"buy","quantity":"0.02","limit":"1543.74","mid":1543.735}]}
> {"jsonrpc":"2.0","id":8,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"kraken","baseSize":0.02,"hours":24,"hlSide":"buy"}}}
Response summary: {"dryRun":true,"baseSize":"0.02","commonLot":"0.001","grossUsd":"61.697","hours":24,"basisBps":5.83676514,"hourlyFundingUsd":-0.00012272,"expectedFundingUsd":-0.00294539,"slippageUsd":0.004,"entryFeesUsd":0.0323889,"exitFeesUsd":0.0323892,"builderFeesUsd":0.061714,"totalCostUsd":0.1304921,"netExpectedPnlUsd":-0.13343749,"ifBasisClosesPnlUsd":-0.15143749,"breakevenHours":null,"legs":[{"venue":"hyperliquid","symbol":"ETH","kind":"perp","side":"buy","quantity":"0.02","limit":"1542.9","mid":1542.85},{"venue":"kraken","symbol":"PF_ETHUSD","kind":"perp","side":"sell","quantity":"0.02","limit":"1541.9","mid":1541.95}]}
> {"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.02,"hours":24,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":9}
> {"jsonrpc":"2.0","id":10,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.02,"hours":24,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":10}
> {"jsonrpc":"2.0","id":11,"method":"tools/call","params":{"name":"cancel_hedge_orders","arguments":{"hedgeId":"afe33476-ed6a-4b27-9edc-5f9c751fef0f","dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":11}
> {"jsonrpc":"2.0","id":12,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"eth-usd","exchange":"binance","baseSize":0.02,"hours":24}}}
< {"result":{"content":[{"type":"text","text":"Invalid arguments. Check tool schema and omit credentials."}],"isError":true},"jsonrpc":"2.0","id":12}
> {"jsonrpc":"2.0","id":13,"method":"tools/call","params":{"name":"plan_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":-1,"hours":24}}}
< {"result":{"content":[{"type":"text","text":"Invalid arguments. Check tool schema and omit credentials."}],"isError":true},"jsonrpc":"2.0","id":13}
> {"jsonrpc":"2.0","id":14,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":1,"hours":24}}}
< {"result":{"content":[{"type":"text","text":"Two orders and $100 gross maximum"}],"isError":true},"jsonrpc":"2.0","id":14}
> {"jsonrpc":"2.0","id":15,"method":"tools/call","params":{"name":"nonexistent_tool","arguments":{}}}
< {"jsonrpc":"2.0","id":15,"error":{"code":-32601,"message":"MCP error -32601: Unknown tool"}}
```

- HTTP initialized: 202
- HTTP bad origin {"origin":"https://evil.example"}: 403
- HTTP bad host {"host":"evil.example"}: 403
- HTTP malformed JSON: 400
- SIGTERM: exit code 0, signal null.
- stderr: Listening at http://127.0.0.1:44095/mcp

### stdio-no-live-with-fake-keys

```text
> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw-jsonrpc","version":"1"}}}
< {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"hl-cex-hedge-mcp","version":"0.1.0"},"instructions":"Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. Always review matched size, cost assumptions and residuals. Simulation only."},"jsonrpc":"2.0","id":1}
> {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
Tools and annotations: [{"name":"list_supported_exchanges","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"scan_hedge_opportunities","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"calculate_hedge_breakeven","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"plan_hedge","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"execute_hedge","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":false,"openWorldHint":true}},{"name":"get_hedge_status","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"cancel_hedge_orders","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":true,"openWorldHint":true}}]
> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":3}
```

- Closed stdin: exit code 0, signal null.

### stdio-live-no-keys

```text
> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw-jsonrpc","version":"1"}}}
< {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"hl-cex-hedge-mcp","version":"0.1.0"},"instructions":"Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. Always review matched size, cost assumptions and residuals. Live mode enabled."},"jsonrpc":"2.0","id":1}
> {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
Tools and annotations: [{"name":"list_supported_exchanges","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"scan_hedge_opportunities","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"calculate_hedge_breakeven","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"plan_hedge","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"execute_hedge","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":false,"openWorldHint":true}},{"name":"get_hedge_status","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"cancel_hedge_orders","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":true,"openWorldHint":true}}]
> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Missing environment credentials"}],"isError":true},"jsonrpc":"2.0","id":3}
```

- Closed stdin: exit code 0, signal null.
- stderr: LIVE mode. Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill.

### stdio-mock-live

```text
> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw-jsonrpc","version":"1"}}}
< {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"hl-cex-hedge-mcp","version":"0.1.0"},"instructions":"Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. Always review matched size, cost assumptions and residuals. Live mode enabled."},"jsonrpc":"2.0","id":1}
> {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
Tools and annotations: [{"name":"list_supported_exchanges","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"scan_hedge_opportunities","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"calculate_hedge_breakeven","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"plan_hedge","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"execute_hedge","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":false,"openWorldHint":true}},{"name":"get_hedge_status","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"cancel_hedge_orders","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":true,"openWorldHint":true}}]
> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":1,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Two orders and $100 gross maximum"}],"isError":true},"jsonrpc":"2.0","id":3}
> {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":false}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":4}
> {"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"{\"dryRun\":false,\"hedgeId\":\"b86942ec-a435-488e-9662-73710b818907\",\"baseSize\":\"0.42\",\"grossUsd\":\"84.504\",\"orders\":[{\"venue\":\"hyperliquid\",\"symbol\":\"ETH\",\"side\":\"sell\",\"orderId\":\"321\",\"state\":\"closed\",\"confirmedBase\":\"0.42\"},{\"venue\":\"binance\",\"symbol\":\"ETHUSDT\",\"side\":\"buy\",\"orderId\":\"123\",\"state\":\"closed\",\"confirmedBase\":\"0.2\"}],\"confirmedNetBase\":\"-0.22\",\"residualBase\":\"-0.22\",\"needsReview\":true}"}],"structuredContent":{"dryRun":false,"hedgeId":"b86942ec-a435-488e-9662-73710b818907","baseSize":"0.42","grossUsd":"84.504","orders":[{"venue":"hyperliquid","symbol":"ETH","side":"sell","orderId":"321","state":"closed","confirmedBase":"0.42"},{"venue":"binance","symbol":"ETHUSDT","side":"buy","orderId":"123","state":"closed","confirmedBase":"0.2"}],"confirmedNetBase":"-0.22","residualBase":"-0.22","needsReview":true}},"jsonrpc":"2.0","id":5}
> {"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Execution pending or unknown. Reconcile before another submission."}],"isError":true},"jsonrpc":"2.0","id":7}
> {"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"{\"dryRun\":false,\"hedgeId\":\"ae33ed89-fcc3-4146-9bc0-0b715b6f157e\",\"baseSize\":\"0.42\",\"grossUsd\":\"84.504\",\"orders\":[{\"venue\":\"hyperliquid\",\"symbol\":\"ETH\",\"side\":\"sell\",\"orderId\":\"321\",\"state\":\"closed\",\"confirmedBase\":\"0.42\"},{\"venue\":\"binance\",\"symbol\":\"ETHUSDT\",\"side\":\"buy\",\"orderId\":\"123\",\"state\":\"closed\",\"confirmedBase\":\"0.2\"}],\"confirmedNetBase\":\"-0.22\",\"residualBase\":\"-0.22\",\"needsReview\":true}"}],"structuredContent":{"dryRun":false,"hedgeId":"ae33ed89-fcc3-4146-9bc0-0b715b6f157e","baseSize":"0.42","grossUsd":"84.504","orders":[{"venue":"hyperliquid","symbol":"ETH","side":"sell","orderId":"321","state":"closed","confirmedBase":"0.42"},{"venue":"binance","symbol":"ETHUSDT","side":"buy","orderId":"123","state":"closed","confirmedBase":"0.2"}],"confirmedNetBase":"-0.22","residualBase":"-0.22","needsReview":true}},"jsonrpc":"2.0","id":6}
> {"jsonrpc":"2.0","id":8,"method":"tools/call","params":{"name":"get_hedge_status","arguments":{"hedgeId":"b86942ec-a435-488e-9662-73710b818907"}}}
< {"result":{"content":[{"type":"text","text":"{\"hedgeId\":\"b86942ec-a435-488e-9662-73710b818907\",\"baseSize\":\"0.42\",\"grossUsd\":\"84.504\",\"orders\":[{\"venue\":\"hyperliquid\",\"symbol\":\"ETH\",\"side\":\"sell\",\"orderId\":\"321\",\"state\":\"closed\",\"confirmedBase\":\"0.42\"},{\"venue\":\"binance\",\"symbol\":\"ETHUSDT\",\"side\":\"buy\",\"orderId\":\"123\",\"state\":\"closed\",\"confirmedBase\":\"0.2\"}],\"confirmedNetBase\":\"-0.22\",\"residualBase\":\"-0.22\",\"needsReview\":true}"}],"structuredContent":{"hedgeId":"b86942ec-a435-488e-9662-73710b818907","baseSize":"0.42","grossUsd":"84.504","orders":[{"venue":"hyperliquid","symbol":"ETH","side":"sell","orderId":"321","state":"closed","confirmedBase":"0.42"},{"venue":"binance","symbol":"ETHUSDT","side":"buy","orderId":"123","state":"closed","confirmedBase":"0.2"}],"confirmedNetBase":"-0.22","residualBase":"-0.22","needsReview":true}},"jsonrpc":"2.0","id":8}
> {"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"cancel_hedge_orders","arguments":{"hedgeId":"f8a7ca90-3c08-4f63-9cf4-4bb007c740b5","dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Unknown hedge ID"}],"isError":true},"jsonrpc":"2.0","id":9}
```

- Closed stdin: exit code 0, signal null.
- stderr: LIVE mode. Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill.

### stdio-mock-lost

```text
> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw-jsonrpc","version":"1"}}}
< {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"hl-cex-hedge-mcp","version":"0.1.0"},"instructions":"Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. Always review matched size, cost assumptions and residuals. Live mode enabled."},"jsonrpc":"2.0","id":1}
> {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
Tools and annotations: [{"name":"list_supported_exchanges","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"scan_hedge_opportunities","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"calculate_hedge_breakeven","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"plan_hedge","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"execute_hedge","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":false,"openWorldHint":true}},{"name":"get_hedge_status","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"cancel_hedge_orders","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":true,"openWorldHint":true}}]
> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"{\"dryRun\":false,\"hedgeId\":\"0445a2a5-c707-4f30-b2f2-addc2a9f14a8\",\"baseSize\":\"0.42\",\"grossUsd\":\"84.504\",\"orders\":[{\"venue\":\"hyperliquid\",\"symbol\":\"ETH\",\"side\":\"sell\",\"orderId\":\"321\",\"state\":\"closed\",\"confirmedBase\":\"0.42\"},{\"venue\":\"binance\",\"symbol\":\"ETHUSDT\",\"side\":\"buy\",\"state\":\"unknown\",\"confirmedBase\":\"0\"}],\"confirmedNetBase\":\"-0.42\",\"residualBase\":null,\"needsReview\":true}"}],"structuredContent":{"dryRun":false,"hedgeId":"0445a2a5-c707-4f30-b2f2-addc2a9f14a8","baseSize":"0.42","grossUsd":"84.504","orders":[{"venue":"hyperliquid","symbol":"ETH","side":"sell","orderId":"321","state":"closed","confirmedBase":"0.42"},{"venue":"binance","symbol":"ETHUSDT","side":"buy","state":"unknown","confirmedBase":"0"}],"confirmedNetBase":"-0.42","residualBase":null,"needsReview":true}},"jsonrpc":"2.0","id":3}
> {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Execution pending or unknown. Reconcile before another submission."}],"isError":true},"jsonrpc":"2.0","id":4}
```

- Closed stdin: exit code 0, signal null.
- stderr: LIVE mode. Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill.

### http-no-live-with-fake-keys

```text
> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw-jsonrpc","version":"1"}}}
< {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"hl-cex-hedge-mcp","version":"0.1.0"},"instructions":"Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. Always review matched size, cost assumptions and residuals. Simulation only."},"jsonrpc":"2.0","id":1}
> {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
Tools and annotations: [{"name":"list_supported_exchanges","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"scan_hedge_opportunities","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"calculate_hedge_breakeven","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"plan_hedge","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"execute_hedge","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":false,"openWorldHint":true}},{"name":"get_hedge_status","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"cancel_hedge_orders","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":true,"openWorldHint":true}}]
> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":3}
```

- HTTP initialized: 202
- SIGTERM: exit code 0, signal null.
- stderr: Listening at http://127.0.0.1:44683/mcp

### http-live-no-keys

```text
> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw-jsonrpc","version":"1"}}}
< {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"hl-cex-hedge-mcp","version":"0.1.0"},"instructions":"Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. Always review matched size, cost assumptions and residuals. Live mode enabled."},"jsonrpc":"2.0","id":1}
> {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
Tools and annotations: [{"name":"list_supported_exchanges","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"scan_hedge_opportunities","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"calculate_hedge_breakeven","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"plan_hedge","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"execute_hedge","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":false,"openWorldHint":true}},{"name":"get_hedge_status","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"cancel_hedge_orders","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":true,"openWorldHint":true}}]
> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Missing environment credentials"}],"isError":true},"jsonrpc":"2.0","id":3}
```

- HTTP initialized: 202
- SIGTERM: exit code 0, signal null.
- stderr: LIVE mode. Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. / Listening at http://127.0.0.1:42139/mcp

### http-mock-live

```text
> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw-jsonrpc","version":"1"}}}
< {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"hl-cex-hedge-mcp","version":"0.1.0"},"instructions":"Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. Always review matched size, cost assumptions and residuals. Live mode enabled."},"jsonrpc":"2.0","id":1}
> {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
Tools and annotations: [{"name":"list_supported_exchanges","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"scan_hedge_opportunities","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"calculate_hedge_breakeven","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"plan_hedge","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"execute_hedge","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":false,"openWorldHint":true}},{"name":"get_hedge_status","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"cancel_hedge_orders","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":true,"openWorldHint":true}}]
> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":1,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Two orders and $100 gross maximum"}],"isError":true},"jsonrpc":"2.0","id":3}
> {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":false}}}
< {"result":{"content":[{"type":"text","text":"Requires --live, dryRun:false and confirmLive:true"}],"isError":true},"jsonrpc":"2.0","id":4}
> {"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"{\"dryRun\":false,\"hedgeId\":\"59be33a7-4f19-48bd-9b3e-96f339e10449\",\"baseSize\":\"0.42\",\"grossUsd\":\"84.504\",\"orders\":[{\"venue\":\"hyperliquid\",\"symbol\":\"ETH\",\"side\":\"sell\",\"orderId\":\"321\",\"state\":\"closed\",\"confirmedBase\":\"0.42\"},{\"venue\":\"binance\",\"symbol\":\"ETHUSDT\",\"side\":\"buy\",\"orderId\":\"123\",\"state\":\"closed\",\"confirmedBase\":\"0.2\"}],\"confirmedNetBase\":\"-0.22\",\"residualBase\":\"-0.22\",\"needsReview\":true}"}],"structuredContent":{"dryRun":false,"hedgeId":"59be33a7-4f19-48bd-9b3e-96f339e10449","baseSize":"0.42","grossUsd":"84.504","orders":[{"venue":"hyperliquid","symbol":"ETH","side":"sell","orderId":"321","state":"closed","confirmedBase":"0.42"},{"venue":"binance","symbol":"ETHUSDT","side":"buy","orderId":"123","state":"closed","confirmedBase":"0.2"}],"confirmedNetBase":"-0.22","residualBase":"-0.22","needsReview":true}},"jsonrpc":"2.0","id":5}
> {"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Execution pending or unknown. Reconcile before another submission."}],"isError":true},"jsonrpc":"2.0","id":7}
> {"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"{\"dryRun\":false,\"hedgeId\":\"fe1f1a79-1de7-41a7-a014-0cfdd569425f\",\"baseSize\":\"0.42\",\"grossUsd\":\"84.504\",\"orders\":[{\"venue\":\"hyperliquid\",\"symbol\":\"ETH\",\"side\":\"sell\",\"orderId\":\"321\",\"state\":\"closed\",\"confirmedBase\":\"0.42\"},{\"venue\":\"binance\",\"symbol\":\"ETHUSDT\",\"side\":\"buy\",\"orderId\":\"123\",\"state\":\"closed\",\"confirmedBase\":\"0.2\"}],\"confirmedNetBase\":\"-0.22\",\"residualBase\":\"-0.22\",\"needsReview\":true}"}],"structuredContent":{"dryRun":false,"hedgeId":"fe1f1a79-1de7-41a7-a014-0cfdd569425f","baseSize":"0.42","grossUsd":"84.504","orders":[{"venue":"hyperliquid","symbol":"ETH","side":"sell","orderId":"321","state":"closed","confirmedBase":"0.42"},{"venue":"binance","symbol":"ETHUSDT","side":"buy","orderId":"123","state":"closed","confirmedBase":"0.2"}],"confirmedNetBase":"-0.22","residualBase":"-0.22","needsReview":true}},"jsonrpc":"2.0","id":6}
> {"jsonrpc":"2.0","id":8,"method":"tools/call","params":{"name":"get_hedge_status","arguments":{"hedgeId":"59be33a7-4f19-48bd-9b3e-96f339e10449"}}}
< {"result":{"content":[{"type":"text","text":"{\"hedgeId\":\"59be33a7-4f19-48bd-9b3e-96f339e10449\",\"baseSize\":\"0.42\",\"grossUsd\":\"84.504\",\"orders\":[{\"venue\":\"hyperliquid\",\"symbol\":\"ETH\",\"side\":\"sell\",\"orderId\":\"321\",\"state\":\"closed\",\"confirmedBase\":\"0.42\"},{\"venue\":\"binance\",\"symbol\":\"ETHUSDT\",\"side\":\"buy\",\"orderId\":\"123\",\"state\":\"closed\",\"confirmedBase\":\"0.2\"}],\"confirmedNetBase\":\"-0.22\",\"residualBase\":\"-0.22\",\"needsReview\":true}"}],"structuredContent":{"hedgeId":"59be33a7-4f19-48bd-9b3e-96f339e10449","baseSize":"0.42","grossUsd":"84.504","orders":[{"venue":"hyperliquid","symbol":"ETH","side":"sell","orderId":"321","state":"closed","confirmedBase":"0.42"},{"venue":"binance","symbol":"ETHUSDT","side":"buy","orderId":"123","state":"closed","confirmedBase":"0.2"}],"confirmedNetBase":"-0.22","residualBase":"-0.22","needsReview":true}},"jsonrpc":"2.0","id":8}
> {"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"cancel_hedge_orders","arguments":{"hedgeId":"ce6c5003-f0a9-4ca8-90c8-484f9f203ec4","dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Unknown hedge ID"}],"isError":true},"jsonrpc":"2.0","id":9}
```

- HTTP initialized: 202
- SIGTERM: exit code 0, signal null.
- stderr: LIVE mode. Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. / Listening at http://127.0.0.1:33815/mcp

### http-mock-lost

```text
> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw-jsonrpc","version":"1"}}}
< {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"hl-cex-hedge-mcp","version":"0.1.0"},"instructions":"Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. Always review matched size, cost assumptions and residuals. Live mode enabled."},"jsonrpc":"2.0","id":1}
> {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
Tools and annotations: [{"name":"list_supported_exchanges","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":false}},{"name":"scan_hedge_opportunities","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"calculate_hedge_breakeven","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"plan_hedge","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"execute_hedge","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":false,"openWorldHint":true}},{"name":"get_hedge_status","annotations":{"readOnlyHint":true,"destructiveHint":false,"idempotentHint":true,"openWorldHint":true}},{"name":"cancel_hedge_orders","annotations":{"readOnlyHint":false,"destructiveHint":true,"idempotentHint":true,"openWorldHint":true}}]
> {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"{\"dryRun\":false,\"hedgeId\":\"80924906-e858-4e92-8481-0a30d6c58c06\",\"baseSize\":\"0.42\",\"grossUsd\":\"84.504\",\"orders\":[{\"venue\":\"hyperliquid\",\"symbol\":\"ETH\",\"side\":\"sell\",\"orderId\":\"321\",\"state\":\"closed\",\"confirmedBase\":\"0.42\"},{\"venue\":\"binance\",\"symbol\":\"ETHUSDT\",\"side\":\"buy\",\"state\":\"unknown\",\"confirmedBase\":\"0\"}],\"confirmedNetBase\":\"-0.42\",\"residualBase\":null,\"needsReview\":true}"}],"structuredContent":{"dryRun":false,"hedgeId":"80924906-e858-4e92-8481-0a30d6c58c06","baseSize":"0.42","grossUsd":"84.504","orders":[{"venue":"hyperliquid","symbol":"ETH","side":"sell","orderId":"321","state":"closed","confirmedBase":"0.42"},{"venue":"binance","symbol":"ETHUSDT","side":"buy","state":"unknown","confirmedBase":"0"}],"confirmedNetBase":"-0.42","residualBase":null,"needsReview":true}},"jsonrpc":"2.0","id":3}
> {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"execute_hedge","arguments":{"coin":"ETH","exchange":"binance","baseSize":0.42349,"hours":48,"dryRun":false,"confirmLive":true}}}
< {"result":{"content":[{"type":"text","text":"Execution pending or unknown. Reconcile before another submission."}],"isError":true},"jsonrpc":"2.0","id":4}
```

- HTTP initialized: 202
- SIGTERM: exit code 0, signal null.
- stderr: LIVE mode. Hyperliquid SDK 1.2.0 uses referral code SIEBLY and may submit 0.1% builder-fee approval. The model charges 0.1% on each Hyperliquid fill. / Listening at http://127.0.0.1:38619/mcp

### stdio: captured mocked signed exchange requests

Sessions in launch order: without `--live` but with fake credentials; with `--live` and no credentials; mocked `--live`; mocked `--live` with a lost Binance acknowledgement.

Session 1:

```text
No signed requests.
```

Session 2:

```text
No signed requests.
```

Session 3:

```text
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"referral":"SIEBLY"}
{"route":"/fapi/v1/order","method":"POST","authenticated":true,"prefix":"x-AmC1cKnh","signed":true}
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"builder":{"b":"SDK builder address present","f":100}}
{"route":"/fapi/v1/order","method":"GET","authenticated":true,"signed":true}
{"route":"/fapi/v1/order","method":"DELETE","authenticated":true,"signed":true}
{"route":"/fapi/v1/order","method":"GET","authenticated":true,"signed":true}
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"referral":"SIEBLY"}
{"route":"/fapi/v1/order","method":"POST","authenticated":true,"prefix":"x-AmC1cKnh","signed":true}
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"builder":{"b":"SDK builder address present","f":100}}
{"route":"/fapi/v1/order","method":"GET","authenticated":true,"signed":true}
{"route":"/fapi/v1/order","method":"DELETE","authenticated":true,"signed":true}
{"route":"/fapi/v1/order","method":"GET","authenticated":true,"signed":true}
```

Session 4:

```text
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"referral":"SIEBLY"}
{"route":"/fapi/v1/order","method":"POST","authenticated":true,"prefix":"x-AmC1cKnh","signed":true}
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"builder":{"b":"SDK builder address present","f":100}}
```


### http: captured mocked signed exchange requests

Sessions in launch order: without `--live` but with fake credentials; with `--live` and no credentials; mocked `--live`; mocked `--live` with a lost Binance acknowledgement.

Session 1:

```text
No signed requests.
```

Session 2:

```text
No signed requests.
```

Session 3:

```text
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"referral":"SIEBLY"}
{"route":"/fapi/v1/order","method":"POST","authenticated":true,"prefix":"x-AmC1cKnh","signed":true}
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"builder":{"b":"SDK builder address present","f":100}}
{"route":"/fapi/v1/order","method":"GET","authenticated":true,"signed":true}
{"route":"/fapi/v1/order","method":"DELETE","authenticated":true,"signed":true}
{"route":"/fapi/v1/order","method":"GET","authenticated":true,"signed":true}
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"referral":"SIEBLY"}
{"route":"/fapi/v1/order","method":"POST","authenticated":true,"prefix":"x-AmC1cKnh","signed":true}
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"builder":{"b":"SDK builder address present","f":100}}
{"route":"/fapi/v1/order","method":"GET","authenticated":true,"signed":true}
{"route":"/fapi/v1/order","method":"DELETE","authenticated":true,"signed":true}
{"route":"/fapi/v1/order","method":"GET","authenticated":true,"signed":true}
```

Session 4:

```text
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"referral":"SIEBLY"}
{"route":"/fapi/v1/order","method":"POST","authenticated":true,"prefix":"x-AmC1cKnh","signed":true}
{"route":"/exchange","method":"POST","authenticated":false,"signed":true,"builder":{"b":"SDK builder address present","f":100}}
```

## Earlier verification — 2026-12-26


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

### What the tests establish

- Both built-server transports completed `initialize`, `notifications/initialized`, `tools/list` and `tools/call`. Tests check the instructions, write disclosures, input schemas, all four annotation hints, unknown tools, unrecognized credential fields and default dry runs. Stdio exits on EOF, HTTP exits on SIGTERM, and foreign Host and Origin values were refused. The official MCP client also exercised HTTP and the installed stdio binary.
- The mocked scan returned 21 opportunities across the seven CEXs, sorted by net expected PnL. The 14 CEX market tests check keyless GETs, signed submissions, fill queries and cancellation. Attribution checks cover Binance client ID prefixes, Bybit referral headers, OKX tags, Bitget and Gate.io channels, KuCoin partner headers and signatures, and Kraken broker fields. The Hyperliquid test observes the signed SIEBLY referral and builder fee field of 100.
- The execution tests submit both legs with fake signing inputs. A rejected short and a partially filled long left +0.2 ETH after cancellation. A lost long acknowledgement left a known −0.42 ETH short and an unknown final residual. A failed cleanup kept the long open until explicit cancellation confirmed −0.22 ETH residual. Both transports refused overlapping submissions, missing consent, missing credentials and caller-supplied order IDs. Tests also injected a fake credential into venue errors and checked response text and output streams.
- Domain checks include non-dividing lot increments, tick rules, native contract conversion, malformed and crossed books, insufficient liquidity, minimums, side selection, signed funding, spot, fee units and nonpositive carry. Ledger tests cover the $100 boundary, excessive order counts, preflight failure, contradictory fills, unknown outcomes and scoped cancellation.

### Captured experiment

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
