const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  readText,
  readJson,
  readYaml,
  workflowFiles,
  setupNodeSteps,
} = require("./helpers");

describe("fast-feedback", () => {
  const pinned = readText(".nvmrc").trim();

  it("AC-9: .nvmrc pins a single major Node version", () => {
    assert.match(pinned, /^\d+$/);
  });

  it("AC-9: root engines.node allows exactly the .nvmrc major", () => {
    const major = Number(pinned);
    assert.equal(
      readJson("package.json").engines?.node,
      `>=${major} <${major + 1}`,
    );
  });

  for (const file of workflowFiles()) {
    it(`AC-9: ${file} takes its Node version from .nvmrc`, () => {
      for (const step of setupNodeSteps(readYaml(file))) {
        assert.equal(step.with?.["node-version-file"], ".nvmrc");
        assert.equal(step.with?.["node-version"], undefined);
      }
    });
  }
});
