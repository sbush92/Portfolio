---
status: approved
phase: feature
packages: [root, frontend]
---

# Frontend image: serve the Vite build

## Problem

`Dockerfile.front` copies `frontend/` source into `nginx:alpine` as is. nginx then serves `frontend/index.html`, which loads `/src/main.tsx`: TypeScript and JSX that a browser can't run, with bare imports such as `react` that nothing resolves. So the production image (`ghcr.io/sbush92/portfolio`) can't render the site. Two more gaps sit behind that one. nginx's default config answers a deep link such as `/blog?page=2` with 404, because only `index.html` exists. And the frontend calls `/api/blog` on its own origin, but nothing in the image forwards `/api` to the backend, so the Blog page can't load posts even once the app runs. This is part 1 of issue #174.

## Scope

In:

- `Dockerfile.front`: a multi-stage build. A Node stage runs `npm ci` and the frontend build; the nginx stage copies only `frontend/dist/`.
- `nginx/default.conf` (new): SPA fallback to `index.html`, and a `/api/` proxy to the backend service.
- `.dockerignore` (new, repo root): keeps `node_modules`, `dist`, `.git` and `.env` files out of the build context.
- `harness/frontend-image.test.js` (new): static checks on the three files above.
- `AGENTS.md` and `frontend/AGENTS.md`: drop the known issue and describe the new image.

Out:

- `backend/package-lock.json` drift (#174 part 2): its own spec and PR.
- Building or smoke-testing the image in CI: a later spec if wanted. Today Jenkins is the only thing that builds images.
- Any change to `Jenkinsfile`, `docker-compose.yml`, the backend image, GHCR or the deploy server. Jenkins already runs `docker build -f Dockerfile.front .` from the repo root, so no pipeline change is needed.
- TLS, caching headers and compression tuning in nginx: later, if wanted.

## Behaviour

`Dockerfile.front`:

```dockerfile
# Build stage
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
RUN npm ci --workspace frontend --include-workspace-root=false --ignore-scripts
COPY test-support/fixtures/ test-support/fixtures/
COPY frontend/ frontend/
RUN npm run build --workspace frontend

# Serve stage
FROM nginx:alpine
RUN rm -rf /usr/share/nginx/html/*
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist/ /usr/share/nginx/html/
EXPOSE 80
```

- The build stage uses Node 26, matching `.nvmrc`, and installs from the root `package-lock.json` (the only lockfile the frontend has). `backend/package.json` is copied only because npm needs every workspace manifest to read the lockfile. `--ignore-scripts` skips the root `prepare` script, which installs git hooks. `test-support/fixtures/` is copied because `npm run build` starts with `tsc -b`, which also typechecks the tests (`tsconfig.test.json`), and `Blog.test.tsx` imports `blog-posts.json`. The fixture never reaches the final image.
- These steps were dry-run outside Docker on 2026-12-10 (same files, same commands): the build produced `dist/index.html` loading `/assets/index-<hash>.js`. Without the fixture copy, `tsc -b` failed with TS2307.
- The final image holds nginx, `nginx/default.conf` and the contents of `frontend/dist/`: `index.html`, `assets/` and everything from `frontend/public/`. No `src/`, `node_modules` or `package.json`.

`nginx/default.conf`:

```nginx
server {
    listen 80;
    root /usr/share/nginx/html;

    location /api/ {
        # Docker's embedded DNS. The backend is looked up per request, so
        # nginx starts without it and follows a recreated backend container.
        resolver 127.0.0.11 valid=10s;
        resolver_timeout 5s;
        set $backend backend:8080;
        rewrite ^/api/(.*)$ /$1 break;
        proxy_pass http://$backend;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

- The `rewrite` strips the `/api` prefix and keeps the query string, matching the Vite dev proxy (`/api/blog?page=2` → backend `/blog?page=2`). `backend` is the service name in `docker-compose.yml`, on the shared `appnet` network.
- `proxy_pass` takes a variable, so nginx resolves `backend` per request through Docker's DNS (`127.0.0.11`, cached 10 s) instead of once at startup. nginx starts even when no backend exists (it would otherwise exit with `host not found in upstream "backend"`), and it follows the backend's new address after Jenkins recreates that container. With no backend, `/api/*` returns 502.
- Any other path that isn't a file serves `index.html`, so React Router handles `/about`, `/work`, `/blog?page=2`, `/contact` and `/code-of-conduct`. A missing asset under `/assets/` also falls back to `index.html` (default nginx SPA behaviour; see Open questions).

`.dockerignore` (repo root) lists at least: `**/node_modules`, `frontend/dist`, `.git`, `**/.env`, `**/.env.*`, `playwright-report`, `test-results`. The backend image builds from the `./backend` context, so this file doesn't affect it.

## Acceptance criteria

- **AC-1:** Given `Dockerfile.front`, when it is parsed, then it has a stage `FROM node:26-alpine AS build` that runs `npm ci` and `npm run build --workspace frontend`, and the last stage is `FROM nginx:alpine`. Proof: `harness/frontend-image.test.js`
- **AC-2:** Given `Dockerfile.front`, when its final stage is parsed, then it copies `/app/frontend/dist/` from the `build` stage into `/usr/share/nginx/html/`, and no `COPY` in that stage has `frontend/` (source) as its local source. Proof: `harness/frontend-image.test.js`
- **AC-3:** Given the Node version in `Dockerfile.front` and in `.nvmrc`, when they are compared, then the major versions are equal, so the image builds on the version the check runs on. Proof: `harness/frontend-image.test.js`
- **AC-4:** Given `nginx/default.conf`, when it is parsed, then `location /` has `try_files $uri $uri/ /index.html`, and `Dockerfile.front` copies the file to `/etc/nginx/conf.d/default.conf`. Proof: `harness/frontend-image.test.js`
- **AC-5:** Given `nginx/default.conf`, when it is parsed, then `location /api/` has `resolver 127.0.0.11`, `set $backend backend:8080`, `rewrite ^/api/(.*)$ /$1 break` and `proxy_pass http://$backend` (looked up per request, prefix stripped), and `backend` is a service in `docker-compose.yml` listening on 8080. Proof: `harness/frontend-image.test.js`
- **AC-6:** Given the root `.dockerignore`, when it is read, then it excludes `node_modules`, `frontend/dist`, `.git` and `.env` files. Proof: `harness/frontend-image.test.js`
- **AC-7:** Given a machine with Docker, when a human runs `docker build -t portfolio-front:test -f Dockerfile.front .` then `docker run --rm -d -p 8088:80 --name pf portfolio-front:test`, then `curl -s http://localhost:8088/` returns HTML containing `<script type="module"` and a `/assets/` script path (not `/src/main.tsx`), `curl -s -o /dev/null -w '%{http_code}' http://localhost:8088/blog?page=2` prints `200`, `docker exec pf ls /usr/share/nginx/html` lists no `src`, and `curl -s -o /dev/null -w '%{http_code}' http://localhost:8088/api/blog` prints `502` (the container keeps running with no backend). Clean up with `docker rm -f pf`. Live procedure.
- **AC-8:** Given the deployed site after a human runs the Jenkins pipeline, when they open https://samuelbush.me/blog, then the page renders and lists posts from the API. Live procedure.

## Open questions

- Should nginx proxy `/api/` to the backend, or should the frontend be built with `VITE_BLOG_API_ENDPOINT` pointing at the backend's port 8080? Default: proxy in nginx. It keeps one origin (no CORS) and matches the dev proxy. The backend's port 8080 stays published in `docker-compose.yml`; closing it is out of scope.
- Should a missing `/assets/*.js` return 404 instead of `index.html`? Default: no, keep plain `try_files` for now. A stale-asset 404 is a nicer failure, but it's tuning, not a fix.
- Should CI build the image on each PR? Default: no, out of scope here (see Scope). AC-7 is a live procedure instead.

## Decisions

- 2026-12-10: Sam approved the spec as drafted, including the nginx `/api/` proxy and the open-question defaults.
- 2026-12-10: Sam agreed to change AC-5 and the nginx Behaviour after the first AC-7 run: with a fixed `proxy_pass http://backend:8080/`, nginx exited at startup (`host not found in upstream "backend"`) when no backend existed. The backend is now looked up per request, and AC-7 also checks `/api/blog` returns 502 with no backend.

## Dependencies

- None. Part 2 of #174 (backend lockfile) is independent.

## Results

- **AC-7** (2026-12-10, Sam's machine, Docker Desktop on Windows/WSL):
  - First run at `6f5b986`, 04:17 UTC: **fail**. The image built, but nginx exited at startup with `host not found in upstream "backend"`. With `--add-host backend:127.0.0.1` every page check passed. This led to the per-request lookup (see Decisions).
  - Re-run at `97c8781`, 04:25 UTC: **pass**. Build exit 0. `/` loads `<script type="module" crossorigin src="/assets/index-Dy4zgkVn.js">`. `/blog?page=2` and `/about` return `200`. `/usr/share/nginx/html` holds `CNAME assets files img index.html manifest.json robots.txt`. `/api/blog` returns `502` after the 5 s resolver timeout, and the container keeps running. The image is 109 MB.
  - Extra check, same run: with a stub `backend` (`python -m http.server 8080`) on a user-defined network, `/api/blog?page=2` reached the stub as `GET /blog?page=2`. Docker DNS resolved the name, the prefix was stripped and the query string was kept.
- **AC-8:** pending until a human merges and runs the Jenkins pipeline.
