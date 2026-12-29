import type { RestClient } from "gateio-api";

// Do not follow redirects with signed requests or reuse a request after a timeout.
export const network = { timeout: 8000, maxRedirects: 0 };

type GateOptions = NonNullable<ConstructorParameters<typeof RestClient>[1]>;

// Gate truncates fractional futures sizes unless this header is present.
// Add only this response-format header; keep the SDK's signed body and broker headers.
export const gateFuturesNetwork: GateOptions = {
  ...network,
  transformRequest(
    data: unknown,
    headers: { set(name: string, value: string): unknown },
  ) {
    headers.set("X-Gate-Size-Decimal", "1");
    return data == null || typeof data === "string"
      ? data
      : JSON.stringify(data);
  },
};
