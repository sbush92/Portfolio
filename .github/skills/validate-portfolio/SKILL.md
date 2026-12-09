---
name: validate-portfolio
description: "Validate changes in this Portfolio repo. Use for deciding and running the right checks for frontend-only, backend-only, or repo-wide work, and for reporting known coverage gaps."
argument-hint: "Describe what changed, for example: frontend only, backend API only, or full-stack blog flow"
user-invocable: true
---

# Validate Portfolio Changes

Validation is one command: run `npm run check` from the repo root. It runs format → lint → typecheck → test and stops at the first failure. For shipped frontend changes, also run `npm run build`.

The Definition of done, and what the check does and doesn't cover, are in [AGENTS.md](../../../AGENTS.md).

## Expected Output

- The commands run and their results.
- What the check doesn't cover for this change. The Status section of [AGENTS.md](../../../AGENTS.md) lists the missing test tiers.
