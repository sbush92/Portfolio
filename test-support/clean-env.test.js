const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { cleanEnv } = require("./clean-env.cjs");

describe("test-pyramid", () => {
  it("AC-7: cleanEnv() drops GIT_* and GitHub event variables, keeps PATH and HOME", () => {
    const env = cleanEnv({
      PATH: "/usr/bin:/bin",
      HOME: "/home/someone",
      GIT_DIR: "/repo/.git",
      GIT_INDEX_FILE: "/repo/.git/index.lock",
      GIT_WORK_TREE: "/repo",
      GIT_AUTHOR_NAME: "x",
      GITHUB_EVENT_NAME: "pull_request",
      GITHUB_EVENT_PATH: "/tmp/event.json",
      GITHUB_OUTPUT: "/tmp/out",
      GITHUB_ENV: "/tmp/env",
      GITHUB_STATE: "/tmp/state",
    });
    assert.deepEqual(env, { PATH: "/usr/bin:/bin", HOME: "/home/someone" });
  });

  it("AC-7: cleanEnv() defaults to process.env and does not change it", () => {
    process.env.GIT_PROBE_FOR_TEST = "1";
    try {
      const before = { ...process.env };
      const env = cleanEnv();
      assert.equal(env.GIT_PROBE_FOR_TEST, undefined);
      assert.equal(env.PATH, process.env.PATH);
      assert.deepEqual(
        { ...process.env },
        before,
        "process.env must not change",
      );
    } finally {
      delete process.env.GIT_PROBE_FOR_TEST;
    }
  });
});
