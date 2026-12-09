---
description: "Prepare a PR-ready validation summary for this Portfolio repo. Use when writing pull request notes, review responses, or validation updates after code changes."
name: "Portfolio PR Validation Summary"
argument-hint: "Describe the change set, for example: frontend blog pagination fix or backend blog endpoint update"
agent: "agent"
---

# Portfolio PR Validation Summary

Follow the Definition of done and Pull requests sections in [AGENTS.md](../../AGENTS.md), and fill in [pull_request_template.md](../pull_request_template.md).

Produce a concise PR-ready section with these headings:

```md
## Validation scope

## Commands and checks

## Result

## Coverage gaps
```

List only commands you actually ran (normally `npm run check`, plus `npm run build` for UI changes), with their results.
