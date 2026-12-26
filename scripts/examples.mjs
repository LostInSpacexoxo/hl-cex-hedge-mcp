import { session, example } from "../test/session.mjs";

// Print the exact JSON-RPC requests and the structured part of the responses.
for (const transport of ["stdio", "http"]) {
  const client = await session(transport, { mock: true });
  try {
    const tools =
      transport === "stdio"
        ? ["calculate_hedge_breakeven", "plan_hedge"]
        : ["execute_hedge"];
    for (const name of tools) {
      const data = await client.call(name, example);
      console.log("Mocked " + transport);
      console.log(JSON.stringify(client.history.at(-1).request));
      console.log(JSON.stringify(data, null, 2));
    }
  } finally {
    await client.close();
  }
}
