# AGENTS

## Purpose

- Use this file as the default working guide for changes in this repository.
- Prefer existing project docs over inference: see [README.md](README.md) and [frontend/README.md](frontend/README.md).

## Repo Shape

- This is a split portfolio app with a React + TypeScript + Vite frontend in `frontend/` and an Express + PostgreSQL backend in `backend/`.
- Frontend application code lives under `frontend/src/`.
- Frontend routing is centralized in `frontend/src/AppRoutes.tsx`; shared page chrome is composed in `frontend/src/App.tsx`.
- The backend entrypoint is `backend/app.js`.
- Database access is centralized in `backend/db/index.js` via environment-backed `pg` client configuration.
- Container deployment uses `docker-compose.yml`, `Dockerfile.front`, `backend/Dockerfile.back`, and the Jenkins pipeline in `Jenkinsfile`.

## Commands

- Node is pinned in `.nvmrc` (26). Use it (`nvm use`) before installing.
- `npm install`: install dependencies from the repo root. It also points git at `.githooks/` (pre-commit runs the check).
- `npm ci`: clean install from the lockfile, without changing it (CI and automated builds).
- `npm run check`: **the one check**: format → lint → typecheck → test, stopping at the first failure (~8s warm). Run it before every commit; the pre-commit hook runs it too. Spec: `docs/specs/fast-feedback.md`.
- `npm run format`: fix formatting with Prettier.
- `npm test`: root and harness tests (`node --test`), then each workspace's `test` script.
- `npm run lint`: root ESLint, then each workspace's `lint` script.
- `npm start`: Vite frontend dev server only (not the backend).
- `npm run build`: production frontend build.
- `npm run test:pw`: Playwright browser tests (local Vite; CI workflow currently disabled).

## Working Rules

- Never skip the pre-commit hook with `--no-verify`. If the check fails, fix the step it names.
- A new npm workspace joins the check automatically: list it in the root `package.json` `workspaces` and give it `lint`, `typecheck` and `test` scripts as needed. Run `npm install` after adding it.

- Prefer root npm scripts instead of invoking toolchains directly unless you are debugging a script failure.
- Keep frontend changes inside `frontend/src/` unless the task explicitly requires static assets or Vite config updates.
- Keep backend changes close to `backend/app.js` and `backend/db/index.js`; do not add new API structure unless the task needs it.
- Preserve the existing React style: function components, route-level components under `frontend/src/components/`, and theme wiring through MUI's `ThemeProvider`.
- Preserve the existing backend style: CommonJS modules and direct Express route handlers.

## Pitfalls

- `npm start` only starts the Vite frontend. It does not start the Express backend.
- `e2e-spec.js` is a narrow `node:test` + jsdom smoke test of an inline copy of old menu code, not the app. Backend route tests live in `backend/test/` and inject a fake database. Nothing tests the live frontend-backend integration.
- `backend/routes/blog.js` is currently empty, so backend behavior is owned by `backend/app.js` unless that changes in the task.
- Backend database access depends on environment variables loaded from `backend/.env`.

## Validation

- Run `npm run check` for every change. It must pass before you commit.
- For changes to shipped frontend behaviour, also run `npm run build`.
- Call out what the check doesn't cover: there are no frontend unit tests yet, and no frontend-backend integration tests.
