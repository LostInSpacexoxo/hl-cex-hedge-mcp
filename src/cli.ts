#!/usr/bin/env node
import { createServer as httpServer } from "node:http";
import { parseArgs } from "node:util";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

// SDK debug output can include entire requests. Keep stdio protocol-only.
for (const method of [
  "debug",
  "log",
  "info",
  "warn",
  "error",
  "trace",
] as const)
  console[method] = () => {};
const log = (s: string) => process.stderr.write(s + "\n");
async function main() {
  const { values } = parseArgs({
    options: {
      live: { type: "boolean" },
      http: { type: "boolean" },
      port: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  const usage =
    "hl-cex-hedge-mcp [--http --port 3000] [--live] [--help]\nDefault stdio, simulation only. HTTP listens on 127.0.0.1 at /mcp.";
  if (values.help) {
    log(usage);
    return;
  }
  const { createServer, disclosure } = await import("./server.js");
  const { Ledger } = await import("./ledger.js");
  const live = values.live ?? false;
  if (live) log("LIVE mode. " + disclosure);
  if (!values.http) {
    if (values.port !== undefined) throw Error();
    const server = createServer({ live });
    const transport = new StdioServerTransport();
    await server.connect(transport);
    const close = () => {
      void server.close();
      process.stdin.pause();
    };
    process.once("SIGINT", close);
    process.once("SIGTERM", close);
    process.stdin.once("end", close);
    return;
  }
  const port = Number(values.port ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535 || values.port === "")
    throw Error();
  const ledger = new Ledger();
  const http = httpServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    async (req, res) => {
      const fail = (status: number) => {
        if (!res.headersSent) res.writeHead(status);
        res.end();
      };
      const address = http.address();
      if (!address || typeof address === "string") return fail(503);
      const hosts = ["127.0.0.1", "localhost"].map(
        (x) => x + ":" + address.port,
      );
      const { host, origin } = req.headers;
      if (
        !host ||
        !hosts.includes(host) ||
        (origin !== undefined && origin !== "http://" + host)
      )
        return fail(403);
      if (req.url !== "/mcp") return fail(404);
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return fail(405);
      }
      if (
        req.headers["content-type"]?.split(";")[0].trim() !== "application/json"
      )
        return fail(415);
      try {
        const parts: Buffer[] = [];
        let length = 0;
        for await (const chunk of req) {
          length += chunk.length;
          if (length > 65536) return fail(413);
          parts.push(chunk);
        }
        const body = JSON.parse(Buffer.concat(parts).toString());
        if (!body || typeof body !== "object" || Array.isArray(body))
          return fail(400);
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
          enableJsonResponse: true,
        });
        const server = createServer({ live, ledger });
        res.once("close", () => void server.close());
        await server.connect(transport);
        await transport.handleRequest(req, res, body);
      } catch {
        fail(400);
      }
    },
  );
  http.once("error", () => {
    log("HTTP server failed");
    process.exitCode = 1;
  });
  http.listen(port, "127.0.0.1", () => {
    const a = http.address();
    if (a && typeof a !== "string")
      log("Listening at http://127.0.0.1:" + a.port + "/mcp");
  });
  const close = () => {
    http.close();
    http.closeIdleConnections();
  };
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
}
main().catch(() => {
  log("Startup failed. Use --help for valid arguments.");
  process.exitCode = 1;
});
