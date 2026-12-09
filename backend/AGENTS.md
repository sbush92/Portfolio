# Backend AGENTS

Express 5 API on Node, CommonJS, reading blog posts from PostgreSQL with `pg`. Root rules apply: [../AGENTS.md](../AGENTS.md).

## Commands

Run inside `backend/`, or from the root with `--workspace backend`:

- `npm run lint` runs ESLint with this package's config (`eslint.config.mjs`).
- `npm test` runs `node --test` on `test/**/*.test.js`. These are route tests with a fake database, so they don't need Postgres. The network guard is loaded.
- `npm run test:int` runs `test-int/**/*.int.test.js` against a real Postgres at `TEST_DATABASE_URL` (default 127.0.0.1:55432). Start it from the root with `docker compose -f compose.test.yml up -d`.
- `node app.js` starts the API on port 8080. It needs `.env` and a reachable Postgres.

## Map

```
app.js            entry point: requires db/index.js, calls createApp(db), listens on 0.0.0.0:8080
createApp.js      every route: GET /blog, GET /test, POST /test/:id. Takes the db client as a parameter
db/index.js       pg Client from DATABASEHOST, DATABASEUSER, DATABASEPORT, DATABASEPASSWORD, DATABASE (via dotenv)
routes/blog.js    empty: not wired into the app
models/blogPost.js  empty
test/             node:test route tests (createApp with a fake db)
test-int/         integration tests: fresh schema per run, schema.sql + fixture seed
db/schema.sql     blog_posts table (default 3 columns; not yet checked against production)
Dockerfile.back   production image (node:26-alpine); builds from this folder
package-lock.json used only by Dockerfile.back. The root lockfile is the one npm workspaces use
```

## Gotchas

- Never read or print `.env`. It holds the database credentials. Tests must not need it: inject a fake `db` into `createApp`.
- Requiring `db/index.js` opens a real database connection. Only `app.js` may require it.
- The frontend calls `/api/blog`. Vite strips `/api` in development, so backend routes have no `/api` prefix.
- There are no migrations. `db/schema.sql` describes `blog_posts` for tests only (id, title, content), and nothing applies it to production.
- The `/test` routes are sample endpoints, not product features.

## Specs

- [fast-feedback](../docs/specs/fast-feedback.md): lint and test scripts in the check.
- [project-memory](../docs/specs/project-memory.md): this file.
- [test-pyramid](../docs/specs/test-pyramid.md): integration tests and the network guard.
