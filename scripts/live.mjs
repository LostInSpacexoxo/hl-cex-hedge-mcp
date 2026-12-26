import { session } from "../test/session.mjs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

if (process.env.RUN_LIVE_TESTS !== "1") {
  console.error(
    "Refusing public network requests. Set RUN_LIVE_TESTS=1 to opt in.",
  );
  process.exit(1);
}
execFileSync("npm", ["run", "build"], { stdio: "inherit" });
const venues = [
  "binance",
  "bybit",
  "okx",
  "bitget",
  "gateio",
  "kucoin",
  "kraken",
];
for (const transport of ["stdio", "http"]) {
  const client = await session(transport);
  try {
    const { exchanges, live } = await client.call("list_supported_exchanges");
    assert.deepEqual(exchanges, venues);
    assert.equal(live, false);
    const result = await client.call("scan_hedge_opportunities", {
      coin: "ETH",
      baseSize: 0.2,
      hours: 24,
    });
    const valid = (l) =>
      l &&
      l.mid > 0 &&
      Number(l.tick) > 0 &&
      Number(l.lotBase) > 0 &&
      l.entryVwap > 0 &&
      l.exitVwap > 0 &&
      (l.kind === "spot" ||
        (Number.isFinite(l.fundingRate) && l.intervalHours > 0));
    for (const exchange of ["hyperliquid", ...venues]) {
      const legs = result.opportunities
        .flatMap((x) => x.legs)
        .filter((l) => l.venue === exchange);
      const passed =
        legs.every(valid) &&
        (exchange === "hyperliquid"
          ? legs.length > 0 && legs.every((l) => l.intervalHours === 1)
          : legs.filter((x) => x.kind === "perp").length === 2 &&
            legs.some((x) => x.kind === "spot"));
      console.log(
        transport,
        exchange,
        passed ? "PASS" : "FAIL",
        legs[0]?.symbol ?? "",
        legs[0]?.mid ?? "",
      );
      if (!passed) process.exitCode = 1;
    }
    if (result.failures.length) {
      console.error(result.failures);
      process.exitCode = 1;
    }
  } catch {
    for (const venue of ["hyperliquid", ...venues])
      console.error(transport, venue, "FAIL scan unavailable");
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}
