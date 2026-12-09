#!/usr/bin/env node
// Points git at the repo's tracked hooks (.githooks/). Runs from `npm install`
// via the `prepare` script. It never fails the install: outside a git checkout
// (Docker builds, tarballs) or when .git/config is read-only, it skips.
import { spawnSync } from "node:child_process";

const git = (...args) =>
  spawnSync("git", args, { encoding: "utf8", stdio: "pipe" });

if (git("rev-parse", "--is-inside-work-tree").stdout?.trim() !== "true") {
  console.log("install-hooks: not a git checkout, skipping");
  process.exit(0);
}

if (git("config", "--get", "core.hooksPath").stdout?.trim() === ".githooks") {
  process.exit(0);
}

const result = git("config", "core.hooksPath", ".githooks");
if (result.status === 0) {
  console.log("install-hooks: core.hooksPath set to .githooks");
} else {
  console.warn(
    "install-hooks: could not set core.hooksPath; run `git config core.hooksPath .githooks` yourself",
  );
}
