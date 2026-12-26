import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { randomUUID } from "node:crypto";
import { session, example, trade } from "./session.mjs";

const names = [
  "list_supported_exchanges",
  "scan_hedge_opportunities",
  "calculate_hedge_breakeven",
  "plan_hedge",
  "execute_hedge",
  "get_hedge_status",
  "cancel_hedge_orders",
];
for (const transport of ["stdio", "http"]) {
  test(
    transport + " schemas, simulations, guards and validation",
    async (t) => {
      const { call, rpc, tools, close, url } = await session(transport, {
        mock: true,
      });
      t.after(close);
      assert.deepEqual(
        tools.map((x) => x.name),
        names,
      );
      for (const tool of tools) {
        const write = [names[4], names[6]].includes(tool.name);
        assert.equal(tool.inputSchema.additionalProperties, false);
        assert.deepEqual(tool.annotations, {
          readOnlyHint: !write,
          destructiveHint: write,
          idempotentHint: tool.name !== names[4],
          openWorldHint: tool.name !== names[0],
        });
        if (write) {
          assert.match(tool.description, /SIEBLY.*0\.1%/);
          assert.equal(tool.inputSchema.properties.dryRun.default, true);
        }
      }
      assert.equal((await call(names[0])).exchanges.length, 7);
      const rank = await call(names[1], { coin: "ETH", baseSize: 0.42349 });
      assert.deepEqual(rank.failures, []);
      assert.equal(rank.opportunities.length, 21);
      assert.ok(
        rank.opportunities.every(
          (x, i, a) => !i || x.netExpectedPnlUsd <= a[i - 1].netExpectedPnlUsd,
        ),
      );
      const calc = await call(names[2], example);
      assert.equal(calc.legs[1].intervalHours, 4);
      assert.equal(calc.legs[0].intervalHours, 1);
      const plan = await call(names[3], example);
      assert.deepEqual(plan, { dryRun: true, ...calc });
      assert.deepEqual(await call(names[4], example), plan);
      await assert.rejects(call(names[4], trade), /--live/);
      await assert.rejects(call(names[4], { ...example, baseSize: 1 }), /100/);
      await assert.rejects(
        call(names[3], { ...example, coin: "ETH-USD" }),
        /Invalid/,
      );
      await assert.rejects(
        call(names[3], { ...example, baseSize: -1 }),
        /Invalid/,
      );
      const marker = randomUUID();
      const invalid = await rpc("tools/call", {
        name: names[4],
        arguments: { ...example, apiKey: marker },
      });
      assert.equal(invalid.result.isError, true);
      assert.ok(!JSON.stringify(invalid).includes(marker));
      assert.equal(
        (await rpc("tools/call", { name: "missing" })).error.code,
        -32601,
      );
      await assert.rejects(
        call(names[6], { hedgeId: randomUUID() }),
        /Unknown/,
      );
      if (url) {
        for (const headers of [
          { host: "invalid.test" },
          { origin: "https://invalid.test" },
        ]) {
          const status = await new Promise((resolve, reject) =>
            request(url, { headers }, (r) => {
              r.resume();
              resolve(r.statusCode);
            })
              .on("error", reject)
              .end(),
          );
          assert.equal(status, 403);
        }
        assert.equal((await fetch(url)).status, 405);
      }
    },
  );
  test(
    transport + " live refuses missing credentials and missing consent",
    async (t) => {
      const { call, close } = await session(transport, {
        mock: true,
        live: true,
      });
      t.after(close);
      await assert.rejects(call(names[4], trade), /credentials/);
      await assert.rejects(
        call(names[4], { ...trade, confirmLive: false }),
        /confirmLive/,
      );
      assert.equal((await call(names[4], example)).dryRun, true);
    },
  );
  for (const outcome of ["reject", "lost"]) {
    test(
      transport +
        " mocked signed pair, " +
        outcome +
        ", reconciliation and scoped cancellation",
      async (t) => {
        const { call, close } = await session(transport, {
          mock: true,
          live: true,
          keys: true,
          outcome,
        });
        t.after(close);
        const result = await call(names[4], trade);
        const args = { hedgeId: result.hedgeId };
        assert.equal(result.dryRun, false);
        assert.equal(result.needsReview, true);
        if (outcome === "reject") {
          assert.equal(result.orders[0].state, "rejected");
          assert.equal(result.orders[1].state, "closed");
          assert.equal(result.residualBase, "0.2");
        } else {
          assert.equal(result.orders[0].state, "closed");
          assert.equal(result.orders[1].state, "unknown");
          assert.equal(result.residualBase, null);
          assert.equal(result.confirmedNetBase, "-0.42");
          await assert.rejects(call(names[4], trade), /unknown/);
        }
        assert.equal(
          (await call(names[5], args)).residualBase,
          result.residualBase,
        );
        assert.equal((await call(names[6], args)).dryRun, true);
        assert.equal(
          (await call(names[6], { ...args, dryRun: false, confirmLive: true }))
            .dryRun,
          false,
        );
      },
    );
  }
}
for (const transport of ["http", "stdio"]) {
  test(transport + " concurrent invocations share a reservation", async (t) => {
    const { call, close } = await session(transport, {
      mock: true,
      live: true,
      keys: true,
    });
    t.after(close);
    const both = await Promise.allSettled([
      call(names[4], trade),
      call(names[4], trade),
    ]);
    assert.equal(
      both.filter(
        (x) => x.status === "rejected" && /pending/.test(x.reason.message),
      ).length,
      1,
    );
    const h = both.find((x) => x.status === "fulfilled").value;
    assert.equal(h.residualBase, "-0.22");
  });
}
test("official Streamable HTTP client negotiates and plans a mocked spot hedge", async (t) => {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StreamableHTTPClientTransport } =
    await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
  const { url, close } = await session("http", { mock: true });
  const client = new Client({ name: "http-smoke", version: "1" });
  t.after(async () => {
    await client.close();
    await close();
  });
  await client.connect(new StreamableHTTPClientTransport(new URL(url)));
  assert.equal((await client.listTools()).tools.length, 7);
  const { structuredContent: p } = await client.callTool({
    name: "plan_hedge",
    arguments: { ...example, kind: "spot" },
  });
  assert.equal(p.dryRun, true);
  assert.equal(p.legs[1].fundingRate, 0);
  assert.equal(p.legs[1].side, "buy");
});
for (const transport of ["http", "stdio"]) {
  test(
    transport + " explicit cancellation recovers after unsuccessful cleanup",
    async (t) => {
      const { call, close } = await session(transport, {
        mock: true,
        keys: true,
        live: true,
        outcome: "defer",
      });
      t.after(close);
      const h = await call(names[4], trade);
      const args = { hedgeId: h.hedgeId };
      assert.equal(h.residualBase, null);
      assert.equal(h.orders[1].state, "open");
      await assert.rejects(
        call(names[6], { ...args, dryRun: false }),
        /confirmLive/,
      );
      await assert.rejects(
        call(names[6], {
          ...args,
          dryRun: false,
          confirmLive: true,
          orderId: "123",
        }),
        /Invalid/,
      );
      assert.equal((await call(names[6], args)).dryRun, true);
      assert.equal((await call(names[5], args)).orders[1].state, "open");
      const closed = await call(names[6], {
        ...args,
        dryRun: false,
        confirmLive: true,
      });
      assert.equal(closed.orders[1].state, "closed");
      assert.equal(closed.residualBase, "-0.22");
    },
  );
}
