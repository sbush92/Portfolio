const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
require("./network-guard.cjs");

const BLOCKED = /network-guard: blocked connection to example\.com:443/;

describe("test-pyramid", () => {
  it("AC-5: connecting to a non-loopback host fails with network-guard: blocked", async () => {
    assert.throws(
      () => net.connect({ host: "example.com", port: 443 }),
      BLOCKED,
    );
    assert.throws(() => net.connect(443, "example.com"), BLOCKED);
    await assert.rejects(fetch("https://example.com/"), (error) => {
      assert.match(String(error.cause?.message ?? error.message), BLOCKED);
      return true;
    });
  });

  it("AC-5: connecting to 127.0.0.1 still works", async () => {
    const server = net.createServer((socket) => socket.end("ok"));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    try {
      const reply = await new Promise((resolve, reject) => {
        const socket = net.connect({ host: "127.0.0.1", port });
        let data = "";
        socket.on("data", (chunk) => (data += chunk));
        socket.on("end", () => resolve(data));
        socket.on("error", reject);
      });
      assert.equal(reply, "ok");
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
