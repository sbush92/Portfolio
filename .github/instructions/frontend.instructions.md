---
description: "Use when editing frontend React components, routing, styling, or Vite client code in frontend/src. Covers MUI theme usage, route ownership, API proxy assumptions, and validation steps."
name: "Portfolio Frontend Instructions"
applyTo: "frontend/src/**/*.ts, frontend/src/**/*.tsx"
---

# Portfolio Frontend Instructions

The single source for frontend work is [frontend/AGENTS.md](../../frontend/AGENTS.md): commands, file map, gotchas and specs. The repo-wide rules are in the root [AGENTS.md](../../AGENTS.md).

- Validate every change with `npm run check` from the repo root. For shipped UI changes, also run `npm run build`.
