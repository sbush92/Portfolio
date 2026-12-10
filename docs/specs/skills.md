---
status: implemented
phase: harness
packages: [root]
---

# Skills: write-spec, open-pr, add-page, add-endpoint

## Problem

The same jobs come up again and again: draft a spec, open a PR and see it through CI, add a page, add an API route. Each time, an agent works out the steps from `AGENTS.md` again. It forgets one, such as the spec index row, the nav link or the PR template. Nothing caps CI fix rounds. No procedure says how to hand a human the steps only they can do.

## Scope

In:

- four project skills in `.claude/skills/<name>/SKILL.md`: `write-spec`, `open-pr`, `add-page`, `add-endpoint`;
- the `AGENTS.md` Skills section, and a Limits row for CI fix rounds (2);
- `harness/skills.test.js`, which checks every skill's frontmatter and sections, and that the repo paths each one names exist;
- recording AC-7 of `subagents` and marking that spec `implemented`.

Out:

- `retro`: Layer 11. It needs the collector script and the weekly issue first;
- `add-migration`: the project has no migrations (`backend/db/schema.sql` is for tests only). It is revisited if migrations are added;
- the AI reviewer that `open-pr` reads: Layer 9. Until then, `open-pr` skips that step and says so in its report;
- hooks that enforce what the skills say (merge guard, `--no-verify` guard): Layer 7.

## Behaviour

Each skill is `.claude/skills/<name>/SKILL.md`, with frontmatter `name` (equal to the folder name) and `description`. The description starts with "Use when" and says when to use the skill. The body has these `##` sections, in this order: **Read first**, **Steps**, **Never**, **Stop and report if**, **Report**.

Every Report section has a **Risks** part. It lists any human setup (secrets, labels, settings) and gives the **exact commands** for any step only a human can do.

| Skill          | Use when                                | Steps, in short                                                                                                                                                                                                                                                                                                                                                             |
| -------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `write-spec`   | a feature or harness layer needs a spec | Copy `docs/specs/_template.md` to `docs/specs/<slug>.md` with `status: draft`. Fill every section; each criterion is Given/When/Then with `Proof:` or `Live procedure`. Add a `draft` row to the index in `docs/specs/README.md`. Run `npm run check`. Ask the human to approve, with each open question and its default.                                                   |
| `open-pr`      | work on a branch is ready for review    | Stage named files and run `git commit -F <file>`; the pre-commit hook runs the check. Push the branch. Write the body from `.github/pull_request_template.md`, with the commands run and Risks. Watch CI. Fix failures, at most **2** rounds, then ask a human. Read the AI reviewer's comment, if there is one, and fix blocking findings only. Hand the merge to a human. |
| `add-page`     | a new route-level page is wanted        | Add a component to `frontend/src/components/`. Register its route in `frontend/src/AppRoutes.tsx`. Add a menu item in `frontend/src/components/Header.tsx`. Add the path to the route test in `frontend/src/AppRoutes.test.tsx`. Use theme colours from `frontend/src/theme.ts`. Run `npm run check` and `npm run build`.                                                   |
| `add-endpoint` | a new API route is wanted               | Add the handler in `backend/createApp.js`, with no `/api` prefix and the database only through `createApp(db)`. Add `AC-n:` unit tests in `backend/test/` with a fake `db`. Add an integration test in `backend/test-int/` if the route uses SQL. Call it from the frontend as `/api/<route>`. Run `npm run check`, plus `npm run test:int` when SQL changed.               |

Each skill works from an `approved` spec, except `write-spec`, which makes the draft. `add-page` and `add-endpoint` follow the subagent order in `AGENTS.md`.

**Path check:** a "repo path" is a backticked token with no spaces and no `<`, `*` or `:`, that doesn't start with `/` or `-` (URL paths such as `/api` and flags are not files). It must also contain a `/`, or end in `.md`, `.js`, `.cjs`, `.mjs`, `.ts`, `.tsx`, `.json` or `.yml`. Each one must exist relative to the repo root. Tokens with `<` are placeholders and are skipped.

## Acceptance criteria

- **AC-1:** Given `.claude/skills/`, when the harness test runs, then exactly the folders `add-endpoint`, `add-page`, `open-pr`, `retro` (from [learning-loop](learning-loop.md); amended 2026-12-09) and `write-spec` exist. Each has a `SKILL.md` whose frontmatter `name` equals the folder name and whose `description` starts with "Use when". A missing or bad key fails the test and names the skill. Proof: `harness/skills.test.js`
- **AC-2:** Given any skill, when its body is read, then it has the `##` sections Read first, Steps, Never, Stop and report if, and Report, in that order. Proof: `harness/skills.test.js`
- **AC-3:** Given any skill, when its repo paths are checked (as defined under Behaviour), then each one exists. A path that doesn't exist fails the test and names the skill and the path. Proof: `harness/skills.test.js`
- **AC-4:** Given any skill, when its Report section is read, then it has a Risks part that mentions the exact commands for steps only a human can do. Proof: `harness/skills.test.js`
- **AC-5:** Given `open-pr`, when it is read, then:
  - its Steps name `.github/pull_request_template.md`;
  - they cap CI fix rounds at 2 before asking a human;
  - they hand the merge to a human;
  - its Never section forbids merging, approving, auto-merge, `--no-verify`, force-push and `git commit -a`.

  Proof: `harness/skills.test.js`

- **AC-6:** Given `write-spec`, when it is read, then its Steps use `docs/specs/_template.md`, set `status: draft` and add an index row, and its Never section forbids setting `approved` without a human. Proof: `harness/skills.test.js`
- **AC-7:** Given `AGENTS.md`, when the harness test runs, then:
  - its Skills section names all four skills and no longer says "Planned";
  - its Limits table has a CI fix rounds row with value 2, set in `.claude/skills/open-pr/SKILL.md`.

  Proof: `harness/skills.test.js`

- **AC-8:** Given a Claude Code session in this repo, when the skill list is shown (type `/`), then `write-spec`, `open-pr`, `add-page` and `add-endpoint` appear with their descriptions. Live procedure.
- **AC-9:** Given `subagents.md`, when this PR merges, then its AC-7 result is recorded and its status is `implemented`. Proof: `harness/skills.test.js`

## Open questions

- None open.

## Decisions

- 2026-12-09: Spec approved as drafted, by the repo owner.
- 2026-12-09: `subagents` AC-7 is recorded from this session's evidence: after #160 was pushed, Claude Code 2.1.340 listed the four agents with no load error. The repo owner chose this over a separate `/agents` check.
- 2026-12-09: While implementing, the repo-path definition was narrowed to skip tokens starting with `/` (URL paths such as `/api/blog`) or `-` (flags). AC-3 is unchanged.
- 2026-12-09: AC-1 amended from four skills to five, to add `retro` from [learning-loop](learning-loop.md), with the repo owner's agreement.

## Dependencies

- `specs-first` (implemented): the template and index that `write-spec` fills.
- `subagents`: the agent order that `add-page` and `add-endpoint` follow.

## Results

Recorded 2026-12-09 in a cloud session (Node 26.14.0, npm 11.21.3).

| AC                 | Result                                                                                                                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1 to AC-7, AC-9 | ✅ `harness/skills.test.js`: 8 pass; all 8 failed before the skills, `AGENTS.md` changes and the subagents record existed                                                                                                                          |
| AC-8               | ✅ 2026-12-09: after #161's branch was pushed, Claude Code in the cloud session listed `write-spec`, `open-pr`, `add-page` and `add-endpoint` with their descriptions. Recorded from that evidence by the repo owner's decision (see `hooks` spec) |

Mutations, each turning exactly the named test red:

| Mutation                                                          | Red test                                                 |
| ----------------------------------------------------------------- | -------------------------------------------------------- |
| extra skill folder                                                | AC-1                                                     |
| `name: page` in `add-page`                                        | AC-1                                                     |
| `open-pr` description no longer starts "Use when"                 | AC-1                                                     |
| `add-endpoint` `## Never` renamed                                 | AC-2                                                     |
| `write-spec` Steps moved after Never                              | AC-2                                                     |
| `add-page` names a file that doesn't exist                        | AC-3                                                     |
| `add-page` Report without Risks                                   | AC-4                                                     |
| `add-endpoint` Report without "exact commands"                    | AC-4                                                     |
| `open-pr` allows 3 fix rounds                                     | AC-5                                                     |
| `open-pr` Never drops `--no-verify`                               | AC-5                                                     |
| `open-pr` Steps drop the PR template                              | AC-5                                                     |
| `write-spec` Never drops "set `status: approved` without a human" | AC-6 (green at first; the check was tightened, then red) |
| Limits CI fix rounds 3                                            | AC-7                                                     |
| Skills section says "Planned"                                     | AC-7                                                     |
| subagents AC-7 back to pending                                    | AC-9                                                     |

Found while implementing:

- The first repo-path check flagged `/api` (a URL path) and `backend/.env` (gitignored, so not in a checkout). URL paths and flags are now skipped (see Decisions), and `add-endpoint` refers to "the backend's `.env` file" instead of the path.
