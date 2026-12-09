import { describe, expect, it } from "vitest";
import net from "node:net";

describe("test-pyramid", () => {
  it("AC-6: Vitest tests cannot connect to a non-loopback host", () => {
    expect(() => net.connect({ host: "example.com", port: 443 })).toThrow(
      /network-guard: blocked connection to example\.com:443/,
    );
  });
});
