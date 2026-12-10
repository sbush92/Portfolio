---
status: approved
phase: feature
packages: [root, frontend]
---

# Frontend image serves the Vite build

## Problem

`Dockerfile.front` copies the `frontend/` source folder into nginx. The production image (`ghcr.io/sbush92/portfolio`) therefore serves `index.html` pointing at `/src/main.tsx`, which browsers can't run, and also ships `package.json`, configs and tests. Nothing runs `vite build`. Two smaller gaps show up once the build is served: nginx has no SPA fallback, so a direct load of `/blog` or `/about` returns 404, and nginx doesn't proxy `/api/*`, so the Blog page's `fetch("/api/blog")` fails in production. This affects every visitor to samuelbush.me. Tracked in issue #174 (item 1).

## Scope

In:

- `Dockerfile.front` as a two-stage build: Node builds `frontend/dist`, nginx serves only `dist/`;
- `nginx/default.conf`: SPA fallback and the `/api/` proxy to the backend container;
- a root `.dockerignore` for the `.` build context;
- a harness test that checks those files;
- `AGENTS.md` (remove the known issue, list the new files) and the spec index.

Out:

- **`backend/package-lock.json` drift** (issue #174 item 2): its own spec and PR.
- **The backend image's build context.** `backend/Dockerfile.back` runs `COPY . .` from `./backend` with no `backend/.dockerignore`, so a `backend/.env` on the build machine would be baked into the image. Goes with the item 2 spec, since both change the backend image build.
- **`Jenkinsfile` and `docker-compose.yml`.** The build command (`docker build -f Dockerfile.front .`), image name, port 80 and the `backend` service name stay the same, so neither changes.
- **TLS, caching headers, gzip tuning.** Not needed to fix the bug; a later issue if wanted.

## Behaviour

`Dockerfile.front`:

1. Stage `build`, `FROM node:26-alpine` (the `.nvmrc` major, same as the backend image), `WORKDIR /app`.
2. Copies `package.json`, `package-lock.json`, `frontend/package.json` and `backend/package.json` (npm workspaces need every workspace manifest to match the lockfile), then runs `npm ci --workspace frontend --ignore-scripts`. `--ignore-scripts` skips the root `prepare` script, which installs git hooks and has no `.git` in the image.
3. Copies `test-support/` (the frontend tests import its fixtures, and `tsc -b` typechecks them) and `frontend/`, and runs `npm run build --workspace frontend` (`tsc -b && vite build`). A type error or build error fails `docker build` with a non-zero exit.
4. Final stage `FROM nginx:alpine`: removes the default html, copies `/app/frontend/dist` from the `build` stage to `/usr/share/nginx/html`, copies `nginx/default.conf` to `/etc/nginx/conf.d/default.conf`, `EXPOSE 80`.

`nginx/default.conf` (one `server` on port 80, root `/usr/share/nginx/html`):

- `location /api/ { proxy_pass http://backend:8080/; }`. The trailing slash strips `/api`, the same as the Vite dev proxy. `backend` is the compose service name on `appnet`.
- `location / { try_files $uri $uri/ /index.html; }` so client-side routes load the app.

`.dockerignore` (root): `**/node_modules`, `**/dist`, `.git`, `**/.env`, `**/.env.*`, `playwright-report`, `test-results`, `.claude/worktrees`.

## Acceptance criteria

- **AC-1:** Given `Dockerfile.front`, when the harness test parses it, then it has a stage `FROM node:26-alpine AS build` that runs `npm ci` and `npm run build --workspace frontend`. Proof: `harness/frontend-image.test.js`
- **AC-2:** Given `Dockerfile.front`, when the harness test parses its last stage, then that stage is `FROM nginx:alpine`, copies `--from=build /app/frontend/dist` to `/usr/share/nginx/html`, and has no `COPY` of `./frontend` or `frontend/` from the build context. Proof: `harness/frontend-image.test.js`
- **AC-3:** Given `nginx/default.conf`, when the harness test reads it, then `location /` has `try_files $uri $uri/ /index.html`, and `Dockerfile.front` copies the file to `/etc/nginx/conf.d/default.conf`. Proof: `harness/frontend-image.test.js`
- **AC-4:** Given `nginx/default.conf`, when the harness test reads it, then `location /api/` has `proxy_pass http://backend:8080/;` (trailing slash), and `backend` is a service in `docker-compose.yml`. Proof: `harness/frontend-image.test.js`
- **AC-5:** Given the root `.dockerignore`, when the harness test reads it, then it lists `**/node_modules`, `**/dist`, `.git`, `**/.env` and `**/.env.*`. Proof: `harness/frontend-image.test.js`
- **AC-6:** Given a machine with Docker, when a human runs `docker build -f Dockerfile.front -t portfolio-front:test . && docker run --rm portfolio-front:test ls /usr/share/nginx/html`, then the build exits 0 and the listing has `index.html` and `assets`, and no `src` or `package.json`. Live procedure.
- **AC-7:** Given that image running with `docker run --rm -d -p 8081:80 --name pf-test portfolio-front:test`, when a human runs `curl -s localhost:8081/ | grep -c '/assets/index-'` and `curl -s -o /dev/null -w '%{http_code}' localhost:8081/blog`, then the first prints `1` or more and the second prints `200`. Live procedure.
- **AC-8:** Given a type error added to any `frontend/src` file, when a human runs the AC-6 build, then `docker build` exits non-zero at the `npm run build` step. Live procedure.

## Open questions

- Add the `/api/` proxy here, or leave the API path to another layer? Default: add it. The Blog page calls the relative `/api/blog`, compose publishes the frontend on port 80 with no other proxy in front, so without it the Blog page fails as soon as the build is served.
- If nginx starts before the `backend` hostname resolves, it exits. Use a `resolver` and variable `proxy_pass` to resolve lazily? Default: no; compose `depends_on: backend` starts the backend first on the same network. Revisit if a deploy shows it.
- Check the built image in CI too? Default: no; CI has no Docker build job today. AC-6 to AC-8 are live procedures a human runs before deploy.

## Decisions

- 2026-12-10: Spec approved as drafted, with the default answers to the open questions, by the repo owner.
- 2026-12-10: The build stage also copies `test-support/`. `tsc -b` includes `tsconfig.test.json`, and `Blog.test.tsx` imports `test-support/fixtures/blog-posts.json`, so without it the build fails. Found while simulating the build stage without Docker; the acceptance criteria are unchanged.

## Dependencies

- None.

## Results

Recorded 2026-12-10 in a Linux cloud container, Docker 29.9.3, at `0564691` (master after PR #175 and #176). The container's network goes through a TLS-inspecting proxy, so the build used a throwaway copy of `Dockerfile.front` whose only change is to mount that proxy's CA for the `npm ci` step (`RUN --mount=type=bind,from=ca,... NODE_EXTRA_CA_CERTS=... npm ci ...`, with `--build-context ca=...`). Every other line is the committed file.

- **AC-6: pass.** The build exited 0. `ls /usr/share/nginx/html` listed `CNAME`, `assets`, `files`, `img`, `index.html`, `manifest.json` and `robots.txt`; no `src` and no `package.json`.
- **AC-7: fails as written; passes with a `backend` host.** The literal `docker run --rm -d -p 8081:80 --name pf-test portfolio-front:test` exits at once with `nginx: [emerg] host not found in upstream "backend" in /etc/nginx/conf.d/default.conf:10`, so both `curl` commands get no answer. This is the second open question showing up. Run on a user network next to a stub container named `backend` (nginx on port 8080 that echoes the path), the same commands printed `2` and `200`, and `curl localhost:8081/api/blog` reached the stub as `/blog`, so the `/api` prefix is stripped as specified.
- **AC-8: pass.** With `export const broken: number = "not a number";` appended to `frontend/src/App.tsx`, `docker build` exited 1 at `npm run build --workspace frontend` with `src/App.tsx(21,14): error TS2322`.

In production compose starts `backend` first on `appnet`, so the AC-7 failure only bites when the frontend runs without the backend, or when the backend container is missing at the moment nginx starts.
