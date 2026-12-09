---
status: implemented
phase: harness
packages: [root, frontend, backend]
---

# Fast feedback: one check command

## Problem

No single command proves a change is safe:

- lint covers only the frontend;
- backend tests aren't wired to any script;
- before PR 0 (#156), formatting failed on `master` and PRs to `master` got no lint or tests.

Agents and humans need one cheap command that runs the same way locally, in the pre-commit hook and in CI.

## Scope

In:

- a root `npm run check` command;
- `lint`, `typecheck` and `test` scripts in each workspace;
- a root ESLint config that ignores workspaces (they lint themselves);
- `.nvmrc` plus `engines`;
- a pre-commit hook;
- a CI `check` job;
- harness tests for the workflow and the Node pin.

Out:

- frontend unit tests (Vitest) and the network guard: `test-pyramid` spec (Layer 4);
- the Playwright e2e job (currently disabled on GitHub): Layers 4 and 9;
- the AI reviewer and the required-checks ruleset: Layer 9;
- the lockfile and workflow-branch repair: done in PR 0 (#156).

## Behaviour

`npm run check` runs `scripts/check.mjs`. It prints each step's name, runs the steps in this order, and stops at the first failure with a non-zero exit code:

1. **format:** `prettier --check .`
2. **lint:** `eslint .` at the root, then `npm run lint --workspaces --if-present`
3. **typecheck:** `tsc -p tsconfig.json` at the root, then `npm run typecheck --workspaces --if-present`
4. **test:** `node --test` on the root unit and harness tests, then `npm test --workspaces --if-present`

How a new workspace is picked up:

- A workspace listed in the root `package.json` `workspaces` joins any step for which it defines a script.
- The root ESLint config reads the same list and ignores those folders, so each workspace's own config owns its files.

The pre-commit hook (`.githooks/pre-commit`, installed through `core.hooksPath` by the `prepare` script) runs `npm run check`. If `node` isn't on `PATH`, it looks in the usual version-manager locations itself.

## Acceptance criteria

- **AC-1:** Given a clean tree after `npm ci`, when `npm run check` runs, then:
  - it exits 0;
  - it prints the step names `format`, `lint`, `typecheck` and `test`, in that order;
  - it finishes in under 60s warm.

  Live procedure; results below.

- **AC-2:** Given one unformatted file, when check runs, then:
  - it exits non-zero;
  - the output names that file;
  - no later step runs.

  Live procedure.

- **AC-3:** Given a lint error in `backend/*.js`, when check runs, then it exits non-zero and names `file:line`. Live procedure.
- **AC-4:** Given a type error in `frontend/src`, when check runs, then it exits non-zero and names `file:line` with the TS error code. Live procedure.
- **AC-5:** Given a failing backend test, when check runs, then it exits non-zero and names the test. Live procedure.
- **AC-6:** Given a new workspace `tmp-probe` with `lint`, `typecheck` and `test` scripts, when check runs, then each of its scripts runs, with no root config change other than listing the workspace. Live procedure.
- **AC-7:** Given a staged file that fails formatting, when `git commit` runs from a shell with `PATH=/usr/bin:/bin`, then the commit is blocked and the hook says which step failed. Live procedure.
- **AC-8:** `.github/workflows/check.yml`:
  - runs on `pull_request` and `push` for `master`;
  - uses `npm ci`, `node-version-file: .nvmrc` and `timeout-minutes: 10`;
  - runs `npm run check`.

  Proof: `harness/check-workflow.test.js`.

- **AC-9:** `.nvmrc`, the root `engines.node` field and every workflow that sets up Node agree. Proof: `harness/node-pin.test.js`.
- **AC-10:** `dist/`, `node_modules/`, `.tsupgrader/`, lockfiles and `.claude/worktrees/` are excluded from format and lint. Given a `.claude/worktrees/x` copy of the repo, check still exits 0. Live procedure.
- **AC-11:** Given a pushed PR branch, CI's `check` job reports green on GitHub. Live procedure, recorded after merge.

## Open questions

- Should the backend get `// @ts-check` typechecking? Default: no; revisit later.

## Decisions

- 2026-12-09: Node 26 pinned, matching the production backend image (`node:26-alpine`).
- 2026-12-09: A separate repair PR (PR 0, #156) came first: lockfile, `master` triggers, Prettier.
- 2026-12-09: `@typescript/native` was removed in PR 0 because it made `npm ci` unsatisfiable.
- 2026-12-09: Frontend unit tests will use Vitest with React Testing Library (Layer 4). The backend and harness use `node:test`.
- 2026-12-09: Implemented in #157. AC-11 recorded after merge in the `project-memory` and `specs-first` PR.
- 2026-12-09: `check.yml` replaces `check_quality.yml`. The old file's `lint` and `test` jobs are covered by `check`.

## Dependencies

- PR 0 (#156): merged 2026-12-09.

## Results

Recorded 2026-12-09 in a cloud session on Node 26.14.0 and npm 11.21.3, after a clean `npm ci`.

| AC    | Procedure                                                                         | Result                                                                                                                                                                                                   |
| ----- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1  | `npm run check` on the clean tree                                                 | ✅ exit 0; steps `format` (1.2s), `lint` (2.6s), `typecheck` (3.1s), `test` (1.0s); total **7.9s**                                                                                                       |
| AC-2  | Unformatted `backend/tmp-probe.js`                                                | ✅ exit 1 in 1.8s; `[warn] backend/tmp-probe.js`; only `format` ran                                                                                                                                      |
| AC-3  | `const unused = 1;` in `backend/tmp-probe.js`                                     | ✅ exit 1; `backend/tmp-probe.js 1:7 error 'unused' is assigned a value but never used no-unused-vars`; stopped at `lint`                                                                                |
| AC-4  | `const n: number = "not a number"` in `frontend/src/tmpProbe.ts`                  | ✅ exit 2; `src/tmpProbe.ts(1,7): error TS2322`; stopped at `typecheck`                                                                                                                                  |
| AC-5  | Failing `backend/test/tmp-probe.test.js`                                          | ✅ exit 1; `✖ tmp-probe: deliberately fails` at `test/tmp-probe.test.js:4:1`                                                                                                                             |
| AC-6  | Workspace `tmp-probe` (scripts print markers) added to `workspaces`               | ✅ exit 0; `PROBE-LINT-RAN`, `PROBE-TYPECHECK-RAN` and `PROBE-TEST-RAN` all printed; no other config changed                                                                                             |
| AC-7  | Unformatted file staged; `env -i HOME=$HOME PATH=/usr/bin:/bin git commit`        | ✅ commit blocked (exit 1, `HEAD` unchanged); output names `backend/tmp-probe.js`, step `format` and "commit blocked". On a good tree, the hook found Node v26.14.0 through nvm and `.nvmrc`, and passed |
| AC-8  | `harness/check-workflow.test.js`                                                  | ✅ 6 tests pass. Mutations (timeout 30, branch `main`, `npm install`) each turn one test red                                                                                                             |
| AC-9  | `harness/node-pin.test.js`                                                        | ✅ 6 tests pass. Mutations (`.nvmrc` 24, `release.yml` `node-version: "22"`) each turn one test red                                                                                                      |
| AC-10 | Repo copy at `.claude/worktrees/x` containing a syntax-broken `backend/broken.js` | ✅ check exit 0 in 8.0s; git shows nothing under `.claude/`                                                                                                                                              |
| AC-11 | `check` job on PR #157 (`4f65f7e`)                                                | ✅ passed: started 04:19:42Z, finished 04:20:19Z (37s job, including a clean `npm ci` on Node 26). All checks finished before the merge at 04:23:01Z                                                     |

Found while implementing:

- `npx` silently downloads a missing package from the registry. The runner uses `npx --no-install` so the check never fetches code.
- npm 11 skips unapproved install scripts. CI also sets `CYPRESS_INSTALL_BINARY=0`, because Cypress's binary download is blocked in sandboxed networks and isn't needed for the check.
- The root ESLint config now covers files no lint step covered before: browser-test files, configs, Copilot hook scripts and `e2e-spec.js`. Those files needed small fixes.
