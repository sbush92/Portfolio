---
status: implemented
phase: harness
packages: [root]
---

# Subagents: planner, test-writer, implementer, reviewer

## Problem

One agent session plans, writes tests, implements and judges its own work. It grades against its own reasoning, so it misses what a fresh reader would catch, and nothing stops it from editing a test to make it pass. There is no `.claude/agents/` directory, no turn cap on any agent run, and no rule for how many review rounds happen before a human is asked.

## Scope

In:

- four agent files in `.claude/agents/`: `planner.md`, `test-writer.md`, `implementer.md`, `reviewer.md`;
- the rules for the main session in `AGENTS.md` (Subagents section) and the caps in its Limits table;
- `harness/agents.test.js`, which parses every agent file and checks it;
- recording AC-18 of `test-pyramid` and marking that spec `implemented`.

Out:

- skills that chain the agents (`write-spec`, `open-pr`, …): Layer 6;
- hard enforcement of which paths an agent may edit (a `PreToolUse` hook): Layer 7. In this layer the path limits are instructions in the agent body plus the reviewer's check, not a technical block;
- the CI AI reviewer: Layer 9. The `reviewer` agent here runs locally inside a session.

## Behaviour

Each file in `.claude/agents/` has YAML frontmatter and a Markdown body.

Frontmatter keys: `name` (equals the file name), `description` (says when to use it), `tools` (comma-separated), `model`, `maxTurns`.

| Agent         | tools                               | model    | maxTurns | May edit                                                                         |
| ------------- | ----------------------------------- | -------- | -------- | -------------------------------------------------------------------------------- |
| `planner`     | Read, Grep, Glob                    | `opus`   | 30       | nothing                                                                          |
| `test-writer` | Read, Grep, Glob, Bash, Edit, Write | `sonnet` | 40       | test files (`*.test.*`, `*.spec.*`, `test-int/`, `playwright/`), `test-support/` |
| `implementer` | Read, Grep, Glob, Bash, Edit, Write | `sonnet` | 60       | source and config; never tests, fixtures or specs                                |
| `reviewer`    | Read, Grep, Glob, Bash              | `opus`   | 30       | nothing                                                                          |

- **Read-only** means the `tools` list has none of `Edit`, `Write`, `NotebookEdit`. The reviewer has `Bash` only to run `git diff`, `git log` and `npm run check`; its body forbids anything that writes.
- **No agent** has the `Agent` (or `Task`) tool, so subagents never start subagents.

Each body has these `##` sections, in this order: **Inputs**, **Steps**, **Never**, **Stop and report if**, **Report**.

- `planner` gets an `approved` spec path. Its report: files to touch, order, risks, and an **AC → test map** (criterion, test file, tier). If the spec isn't `approved`, it stops.
- `test-writer` gets the spec path and the approved plan. It writes failing `AC-n:` tests, runs them and shows the failures. A test that passes before any implementation is reported, not kept silently.
- `implementer` gets the spec path and the plan. It makes the tests pass until `npm run check` is green. It never edits tests, fixtures or acceptance criteria; if it believes a test is wrong, it stops and reports which test and why.
- `reviewer` gets **only** the spec path and the base ref, never a summary, the plan or the author's reasoning. It reads the diff itself (`git diff <base>...HEAD`). Its report has Blocking, Should-fix and Nit findings, each with `file:line`, then an AC → proving-test table with `MISSING` where a criterion has no test. It also flags any change to a test, fixture or spec made after the test-writer's commit.

Rules for the main session (`AGENTS.md`, Subagents section):

1. Run planner → (human approves plan) → test-writer → implementer → reviewer, in order.
2. Send blocking findings back to the implementer, or to the test-writer for test gaps.
3. After **2** review rounds that still have blocking findings, stop and ask a human.
4. An agent that hits `maxTurns` gave partial output: report it and ask before going on.
5. Verify every agent report yourself (run `npm run check`, read the diff). A report is a claim, not proof.

The Limits table gains one row per agent `maxTurns` (where set: the agent file) and a row for review rounds (2, where set: `AGENTS.md` Subagents).

## Acceptance criteria

- **AC-1:** Given `.claude/agents/`, when the harness test runs, then exactly the files `planner.md`, `test-writer.md`, `implementer.md` and `reviewer.md` exist, and each has frontmatter with `name` equal to its file name, a non-empty `description`, a non-empty `tools`, a `model` that is one of `opus`, `sonnet`, `haiku` or `inherit`, and an integer `maxTurns` between 1 and 100. A missing or bad key fails and names the file and key. Proof: `harness/agents.test.js`
- **AC-2:** Given `planner` and `reviewer`, when their `tools` are parsed, then neither includes `Edit`, `Write` or `NotebookEdit`; the planner also has no `Bash`. Proof: `harness/agents.test.js`
- **AC-3:** Given any agent file, when its `tools` are parsed, then none includes `Agent` or `Task`. Proof: `harness/agents.test.js`
- **AC-4:** Given any agent file, when its body is read, then it has the `##` sections Inputs, Steps, Never, Stop and report if, and Report, in that order. Proof: `harness/agents.test.js`
- **AC-5:** Given `implementer.md`, when its Never section is read, then it forbids editing tests, fixtures and acceptance criteria, and its Stop and report if section covers a test it believes is wrong. Given `reviewer.md`, when its Inputs section is read, then it names the spec path and base ref and says it gets no summary, plan or reasoning. Proof: `harness/agents.test.js`
- **AC-6:** Given `AGENTS.md`, when the harness test runs, then its Limits table has a row for each agent's `maxTurns` whose value equals the agent file's `maxTurns`, and a review-rounds row with value 2; and its Subagents section names all four agents and no longer says "Planned". Changing a `maxTurns` in one place only fails the test. Proof: `harness/agents.test.js`
- **AC-7:** Given a Claude Code session in this repo, when `/agents` is opened, then the four project agents are listed with their descriptions and no load error. Live procedure.
- **AC-8:** Given `test-pyramid.md`, when this PR merges, then its AC-18 result is recorded from #159's post-merge CI and its status is `implemented`. Proof: `harness/agents.test.js`

## Open questions

- Models: `opus` for planner and reviewer (judgement), `sonnet` for test-writer and implementer (volume)? Default: as in the table.
- `maxTurns` 30 / 40 / 60 / 30? Default: as in the table.

## Decisions

- 2026-12-09: Spec approved as drafted (models and maxTurns as in the table), by the repo owner.

## Dependencies

- `specs-first` (implemented): agents work from `approved` specs and the `AC-n:` naming.
- `test-pyramid`: the tiers the planner maps criteria to.

## Results

Recorded 2026-12-09 in a cloud session (Node 26.14.0, npm 11.21.3).

| AC                 | Result                                                                                                                                                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1 to AC-6, AC-8 | ✅ `harness/agents.test.js`: 7 pass; all 6 failed before the agent files and `AGENTS.md` changes existed. `npm run check` passes in 10.0s                                                                                                                                                      |
| AC-7               | ✅ 2026-12-09: after #160 was pushed, Claude Code 2.1.340 in the cloud session listed `planner`, `test-writer`, `implementer` and `reviewer` as agent types, with their descriptions and tools and no load error. Recorded from that evidence by the repo owner's decision (see `skills` spec) |

Mutations, each turning exactly the named test red:

| Mutation                                         | Red test   |
| ------------------------------------------------ | ---------- |
| planner gets `Edit`                              | AC-2       |
| planner gets `Bash`                              | AC-2       |
| reviewer gets `Write`                            | AC-2       |
| implementer gets `Agent`                         | AC-3       |
| implementer `maxTurns` 50 in the agent file only | AC-6       |
| test-writer `model: gpt-4`                       | AC-1       |
| reviewer `name: review`                          | AC-1       |
| extra agent file                                 | AC-1, AC-6 |
| test-writer `## Never` renamed                   | AC-4       |
| reviewer Inputs no longer mentions reasoning     | AC-5       |
| implementer Never no longer mentions fixtures    | AC-5       |
| review rounds 3 in `AGENTS.md`                   | AC-6       |
| Subagents section says "Planned"                 | AC-6       |
| test-pyramid AC-18 back to pending               | AC-8       |
