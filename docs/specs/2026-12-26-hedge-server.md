# Guarded hedge server v0.1.0

## Goal
Compare Hyperliquid perpetuals against seven CEXs, size opposite legs and offer explicitly gated execution through Siebly SDKs over stdio and loopback Streamable HTTP.

## Decisions
Use SDK public books, contract metadata and funding schedules. Express sizes in base units, intersect lot grids exactly, and bound executable prices with IOC limits. Charge both sides of a modeled round trip, including the disclosed Hyperliquid builder cost. Treat basis convergence as a scenario. Restrict spot to purchases. Cap aggregate gross entry at $100 and two orders, reserve before concurrent submission and retain uncertain exposure. Track only acknowledged orders in process. Fail closed on ambiguous outcomes. No order retries.

## Acceptance
Seven annotated tools, strict input schemas, default simulations, startup and request consent plus environment credentials for writes. Report partial and unknown fills. No raw exchange requests, credential output or attribution changes. Loopback HTTP checks host and origin. Ship a documented installable ESM CLI.

## Test plan
Cover calculations and failure boundaries, SDK attribution and both built MCP transports with local fixtures. Capture reproducible examples. Verify packed installation, import and CLI. Provide a separately gated public market test for all eight SDKs over both transports. Leave it disabled during this run under the no-production-API rule.
