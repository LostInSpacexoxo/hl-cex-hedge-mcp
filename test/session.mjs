import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

export const example = {
  coin: "ETH",
  exchange: "binance",
  baseSize: 0.42349,
  hours: 48,
};
export const trade = { ...example, dryRun: false, confirmLive: true };
export async function session(
  transport,
  {
    cli = "dist/cli.js",
    mock = false,
    keys = false,
    live = false,
    outcome,
    command = process.execPath,
  } = {},
) {
  const http = transport === "http";
  // Allowlist, also for the public-only live probe. Do not inherit credentials.
  const env = { PATH: process.env.PATH };
  const secrets = [];
  if (mock) {
    env.MOCK_OUTCOME = outcome ?? "normal";
    if (keys) {
      env.HYPERLIQUID_PRIVATE_KEY = randomBytes(32).toString("hex");
      env.BINANCE_API_KEY = randomBytes(16).toString("hex");
      env.BINANCE_API_SECRET = randomBytes(32).toString("hex");
      secrets.push(
        env.HYPERLIQUID_PRIVATE_KEY,
        env.BINANCE_API_KEY,
        env.BINANCE_API_SECRET,
      );
    }
  }
  const args = [
    ...(mock ? ["--import", "./test/mock.mjs"] : []),
    ...(cli ? [cli] : []),
    ...(live ? ["--live"] : []),
    ...(http ? ["--http", "--port", "0"] : []),
  ];
  const child = spawn(command, args, { env, stdio: "pipe" });
  const exit = once(child, "exit");
  const deadline = setTimeout(
    () => child.kill("SIGKILL"),
    mock ? 30000 : 180000,
  );
  child.once("exit", () => clearTimeout(deadline));
  let stderr = "",
    stdout = "",
    url;
  const pending = new Map();
  const ready = Promise.withResolvers ? Promise.withResolvers() : deferred();
  function deferred() {
    let resolve;
    const promise = new Promise((r) => {
      resolve = r;
    });
    return { promise, resolve };
  }
  child.stderr.on("data", (data) => {
    stderr += data;
    url = stderr.match(/http:\/\/127\.0\.0\.1:\d+\/mcp/)?.[0];
    if (url) ready.resolve();
  });
  createInterface({ input: child.stdout }).on("line", (line) => {
    stdout += line;
    const reply = JSON.parse(line);
    assert.ok(pending.has(reply.id));
    pending.get(reply.id)(reply);
    pending.delete(reply.id);
  });
  function checkRedaction(s) {
    for (const value of secrets)
      assert.ok(!s.includes(value), "credential leak");
  }
  let id = 0;
  const history = [];
  async function rpc(method, params, notify = false) {
    const request = {
      jsonrpc: "2.0",
      ...(notify ? {} : { id: ++id }),
      method,
      params,
    };
    const body = JSON.stringify(request);
    let response;
    if (http) {
      const result = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": "2025-11-25",
        },
        body,
        signal: AbortSignal.timeout(30000),
      });
      assert.equal(result.status, notify ? 202 : 200);
      if (!notify) response = await result.json();
    } else {
      const data = notify
        ? undefined
        : new Promise((resolve) => pending.set(request.id, resolve));
      child.stdin.write(body + "\n");
      response = await data;
    }
    if (notify) return;
    assert.equal(response.id, request.id);
    assert.equal(response.jsonrpc, "2.0");
    checkRedaction(JSON.stringify(response));
    history.push({ request, response });
    return response;
  }
  async function call(name, args = {}) {
    const r = await rpc("tools/call", { name, arguments: args });
    assert.ok(!r.error);
    if (r.result.isError) throw Error(r.result.content[0].text);
    assert.deepEqual(
      JSON.parse(r.result.content[0].text),
      r.result.structuredContent,
    );
    return r.result.structuredContent;
  }
  async function close() {
    if (http) child.kill("SIGTERM");
    else child.stdin.end();
    const [code, signal] = await exit;
    checkRedaction(stderr + stdout);
    assert.equal(signal, null);
    assert.equal(code, 0);
    if (http) assert.equal(stdout, "");
    if (live) assert.match(stderr, /SIEBLY.*0\.1%/);
  }
  try {
    const established = async () => {
      if (http) await ready.promise;
      const { result: init } = await rpc("initialize", {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "hedge-check", version: "1" },
      });
      assert.match(init.instructions, /SIEBLY.*0\.1%/);
      await rpc("notifications/initialized", {}, true);
      const {
        result: { tools },
      } = await rpc("tools/list", {});
      return { url, rpc, call, tools, close, history };
    };
    return await Promise.race([
      established(),
      exit.then(() => {
        throw Error("Server exited during setup");
      }),
    ]);
  } catch (error) {
    child.kill();
    throw error;
  }
}
