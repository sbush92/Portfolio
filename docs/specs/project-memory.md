---
status: implemented
phase: harness
packages: [root, frontend, backend]
---

# Project memory: AGENTS.md as the single source

## Problem

Every agent session should start with the same, correct context. Today:

- the root `AGENTS.md` is partly stale and has no Status, Definition of done, Boundaries or Limits sections;
- Claude Code doesn't read it (there's no `CLAUDE.md`);
- Copilot reads separate, overlapping files in `.github/` that still name pre-check commands;
- nothing stops these files from drifting away from the real scripts.

## Scope

In:

- rewrite root `AGENTS.md` with the sections listed under Behaviour;
- `CLAUDE.md` as a one-line import of `AGENTS.md`;
- `frontend/AGENTS.md` and `backend/AGENTS.md`;
- turn the Copilot files in `.github/` into thin pointers (decision Q8, 2026-12-09);
- harness tests that keep all of the above from drifting.

Out:

- the specs workflow, template and index: `specs-first` spec (Layer 2), same PR;
- the content of the Subagents, Skills, Hooks, Guardrails, Connected tools, Pull requests and Learning loop sections: each is filled in by its own layer. Here they only say "planned (Layer n)".

## Behaviour

Root `AGENTS.md` has these `##` sections, in this order:

1. **Product:** one paragraph on what the site is.
2. **Status:** what exists and what doesn't. Planned items are marked "planned".
3. **Commands:** one command per line, each with a short comment.
4. **Architecture:** a map of folders and their roles.
5. **Dependency rules:** what may import what. For example, frontend and backend never import each other, and they talk only over HTTP `/api/*`.
6. **Conventions.**
7. **Definition of done:** a numbered list:
   1. approved spec;
   2. `AC-n:` tests;
   3. `npm run check` passes;
   4. no secrets;
   5. docs and `AGENTS.md` updated;
   6. risks and skipped checks reported.
8. **Boundaries:**
   - never read `.env` files;
   - never touch production (the GHCR images, the deploy server, the live site);
   - no destructive git without approval;
   - never merge, approve or push to `master`;
   - commit, push and open PRs only when asked.
9. **Limits:** one table of every cap on an agent run, with where it is set. Today that is the CI `check` job timeout (`.github/workflows/check.yml`). Every later cap is listed as planned with its layer.
10. **Subagents**, **Skills**, **Hooks**, **Guardrails**, **Connected tools**, **Pull requests**, **Learning loop:** each "planned (Layer n)" until its layer lands.

`CLAUDE.md` contains exactly `@AGENTS.md`.

`frontend/AGENTS.md` and `backend/AGENTS.md` each have these sections:

- **Commands:** workspace scripts;
- **Map:** files and their roles;
- **Gotchas:** things like the Vite `/api` proxy, the `VITE_BLOG_API_ENDPOINT` override, `backend/.env`, `createApp(db)` taking an injected database, and the empty `routes/blog.js`;
- **Specs:** the specs that touch this package.

Copilot files become thin pointers:

- `.github/instructions/frontend.instructions.md` and `backend.instructions.md` keep their `applyTo` frontmatter. Their body is a few lines pointing to the package `AGENTS.md` and `npm run check`.
- `.github/skills/validate-portfolio/SKILL.md` and `.github/prompts/pr-validation-summary.prompt.md` point to `npm run check` and the root `AGENTS.md`.
- `.github/hooks/` is deleted (see Decisions).

## Acceptance criteria

- **AC-1:** Given the root `AGENTS.md`, when its `##` headings are read, then they include, in order: Product, Status, Commands, Architecture, Dependency rules, Conventions, Definition of done, Boundaries, Limits. Proof: `harness/agents-md.test.js`.
- **AC-2:** Given `CLAUDE.md`, when it is read, then its trimmed content is exactly `@AGENTS.md`. Proof: `harness/agents-md.test.js`.
- **AC-3:** Given every workspace listed in the root `package.json`, when the harness test runs, then `<workspace>/AGENTS.md` exists and has the headings Commands, Map, Gotchas and Specs. Proof: `harness/agents-md.test.js`.
- **AC-4:** Given any `AGENTS.md`, when it names an `npm run <script>` command, then that script exists in the matching `package.json`: the root one for the root file and for `--workspace` commands, the package's own for package files. A renamed or removed script fails the test. Proof: `harness/agents-md.test.js`.
- **AC-5:** Given any `AGENTS.md` or Copilot pointer file, when it contains a relative Markdown link, then the target exists. Proof: `harness/agents-md.test.js`.
- **AC-6:** Given the Limits table, when the harness test runs, then:
  - every row names a "where set" file;
  - that file exists;
  - the `check` job's `timeout-minutes` in `check.yml` equals the value in the table.

  Proof: `harness/agents-md.test.js`.

- **AC-7:** Given each Copilot instructions, skill and prompt file, when it is read, then:
  - it links to an `AGENTS.md`;
  - it names no lint, build or test command other than `npm run check` or `npm run build`;
  - instructions files keep their `applyTo` frontmatter.

  Proof: `harness/agents-md.test.js`.

## Open questions

- None open.

## Decisions

- 2026-12-09: Copilot files become thin pointers to `AGENTS.md` (Q8).
- 2026-12-09: Layers 1 and 2 ship in one PR, with one spec each.
- 2026-12-09: Spec approved.
- 2026-12-09: The Copilot hooks in `.github/hooks/` are deleted, not repointed. Claude Code hooks arrive in Layer 7.

## Dependencies

- `fast-feedback` (implemented): `npm run check` is the command every file points to.
