#!/usr/bin/env node
// One check command: format → lint → typecheck → test, cheapest first.
// Stops at the first failing command and exits with its code.
// Spec: docs/specs/fast-feedback.md
import { spawnSync } from "node:child_process";

const steps = [
  {
    name: "format",
    commands: [["npx", "--no-install", "prettier", "--check", "."]],
  },
  {
    name: "lint",
    commands: [
      ["npx", "--no-install", "eslint", "."],
      ["npm", "run", "lint", "--workspaces", "--if-present"],
    ],
  },
  {
    name: "typecheck",
    commands: [
      ["npx", "--no-install", "tsc", "-p", "tsconfig.json"],
      ["npm", "run", "typecheck", "--workspaces", "--if-present"],
    ],
  },
  {
    name: "test",
    commands: [
      ["npm", "run", "test:root"],
      ["npm", "test", "--workspaces", "--if-present"],
    ],
  },
];

const started = Date.now();

for (const step of steps) {
  const stepStarted = Date.now();
  console.log(`\n▶ ${step.name}`);

  for (const [cmd, ...args] of step.commands) {
    const result = spawnSync(cmd, args, {
      stdio: "inherit",
      shell: process.platform === "win32",
    });

    if (result.status !== 0) {
      console.error(
        `\n✖ check failed at step "${step.name}": ${[cmd, ...args].join(" ")}`,
      );
      process.exit(result.status ?? 1);
    }
  }

  console.log(
    `✔ ${step.name} (${((Date.now() - stepStarted) / 1000).toFixed(1)}s)`,
  );
}

console.log(
  `\n✔ check passed in ${((Date.now() - started) / 1000).toFixed(1)}s`,
);
