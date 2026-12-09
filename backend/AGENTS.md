# Backend AGENTS

Express 5 API on Node, CommonJS, reading blog posts from PostgreSQL with `pg`. Root rules apply: [../AGENTS.md](../AGENTS.md).

## Commands

Run inside `backend/`, or from the root with `--workspace backend`:

- `npm run lint` runs ESLint with this package's config (`eslint.config.mjs`).
- `npm test` runs `node --test` on `test/**/*.test.js`. These are route tests with a fake database, so they don't need Postgres.
- `node app.js` starts the API on port 8080. It needs `.env` and a reachable Postgres.

## Map

```
app.js            entry point: requires db/index.js, calls createApp(db), listens on 0.0.0.0:8080
createApp.js      every route: GET /blog, GET /test, POST /test/:id. Takes the db client as a parameter
db/index.js       pg Client from DATABASEHOST, DATABASEUSER, DATABASEPORT, DATABASEPASSWORD, DATABASE (via dotenv)
routes/blog.js    empty: not wired into the app
models/blogPost.js  empty
test/             node:test route tests (createApp with a fake db)
Dockerfile.back   production image (node:26-alpine); builds from this folder
package-lock.json used only by Dockerfile.back. The root lockfile is the one npm workspaces use
```

## Gotchas

- Never read or print `.env`. It holds the database credentials. Tests must not need it: inject a fake `db` into `createApp`.
- Requiring `db/index.js` opens a real database connection. Only `app.js` may require it.
- The frontend calls `/api/blog`. Vite strips `/api` in development, so backend routes have no `/api` prefix.
- There's no database schema or migrations in the repo. `GET /blog` assumes a `blog_posts` table exists.
- The `/test` routes are sample endpoints, not product features.

## Specs

- [fast-feedback](../docs/specs/fast-feedback.md): lint and test scripts in the check.
- [project-memory](../docs/specs/project-memory.md): this file.
