import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const cwd = mkdtempSync(join(tmpdir(), "hedge-pack-"));
const name = "hl-cex-hedge-mcp";
try {
  const [pack] = JSON.parse(
    execFileSync("npm", ["pack", "--json", "--pack-destination", cwd], {
      encoding: "utf8",
    }),
  );
  const tarball = join(cwd, pack.filename);
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({ name: "hedge-smoke", private: true }),
  );
  const files = pack.files.map((f) => f.path);
  for (const required of [
    "dist/cli.js",
    "dist/server.js",
    "dist/server.d.ts",
    "README.md",
    "LICENSE",
    "server.json",
    "package.json",
  ])
    assert.ok(files.includes(required));
  for (const path of files) {
    assert.match(
      path,
      /^(?:dist\/[a-z]+\.(?:js|d\.ts)|README\.md|LICENSE|server\.json|package\.json)$/,
    );
    const content = execFileSync("tar", ["-xOf", tarball, "package/" + path], {
      encoding: "utf8",
    });
    assert.doesNotMatch(
      content,
      /\/(?:home|workspace|Users|tmp)\/|[A-Z]:\\Users\\|-----BEGIN [A-Z ]*PRIVATE KEY|\b(?:ghp_|npm_|sk-)[\w-]{25,}|(?:0x)?[0-9a-f]{64}\b|(?:api[_-]?(?:secret|key)|passphrase|private[_-]?key)\s*[:=]\s*["'][^"']{8,}/i,
      path,
    );
  }
  execFileSync(
    "npm",
    ["install", "--ignore-scripts", "--no-fund", "--no-audit", tarball],
    { cwd, stdio: "inherit" },
  );
  const cli = join(cwd, "node_modules", ".bin", name);
  execFileSync(cli, ["--help"], { cwd, stdio: "inherit" });
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import {createServer} from '${name}'; await createServer().close()`,
    ],
    { cwd },
  );
  const client = new Client({ name: "package-smoke", version: "1" });
  const transport = new StdioClientTransport({
    command: cli,
    cwd,
    env: { PATH: process.env.PATH },
  });
  try {
    await client.connect(transport);
    assert.equal(client.getServerVersion()?.version, pack.version);
    assert.equal((await client.listTools()).tools.length, 7);
  } finally {
    await client.close();
  }
  console.log(
    "PASS",
    pack.filename,
    files.length,
    "files, installed CLI, import and MCP handshake",
  );
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
