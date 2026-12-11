const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { readYaml } = require("./helpers");

describe("compose-restart", () => {
  it("AC-1: frontend and backend restart unless stopped", () => {
    const services = readYaml("docker-compose.yml").services ?? {};
    assert.equal(services.frontend?.restart, "unless-stopped");
    assert.equal(services.backend?.restart, "unless-stopped");
  });
});
