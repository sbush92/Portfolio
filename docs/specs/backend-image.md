---
status: approved
phase: feature
packages: [root, backend]
---

# Backend image builds from the root lockfile

## Problem

`backend/Dockerfile.back` builds from `./backend` with its own `backend/package-lock.json`, and runs `npm install`, not `npm ci`. The workspace tests run against the root `package-lock.json`, and Dependabot updates only the root one, so the production API image gets dependency versions nobody tested. It also runs `COPY . .` from `./backend` with no `.dockerignore`, so a `backend/.env` or `backend/node_modules` on the build machine goes into the image, and the database credentials with it. Tracked in issue #174 (item 2).

## Scope

In:

- `backend/Dockerfile.back` builds from the repository root and installs the backend's production dependencies from the root lockfile with `npm ci`;
- delete `backend/package-lock.json`;
- `Jenkinsfile`: the backend `docker build` uses the root context;
- a harness test that checks those files;
- `AGENTS.md`, `backend/AGENTS.md` (remove the known issue, describe the new build) and the spec index.

Out:

- **Running the API as a non-root user, health checks, image size tuning.** Not needed for the bug; a later issue if wanted.
- **The deploy stage of `Jenkinsfile` and `docker-compose.yml`.** The image name, port 8080 and the `env_file` stay the same.
- **The frontend image.** Done in [frontend-image](frontend-image.md).

## Behaviour

`backend/Dockerfile.back`, built with `docker build -f backend/Dockerfile.back .`:

1. `FROM node:26-alpine` (the `.nvmrc` major), `WORKDIR /app`, `ENV NODE_ENV=production`.
2. Copies `package.json`, `package-lock.json`, `backend/package.json` and `frontend/package.json` (npm workspaces need every workspace manifest to match the lockfile), then runs `npm ci --workspace backend --omit=dev --ignore-scripts`. `--ignore-scripts` skips the root `prepare` script (git hooks; no `.git` in the image).
3. Copies `backend/` to `backend/`, sets `WORKDIR /app/backend`, `EXPOSE 8080`, `CMD ["node", "app.js"]`. Node finds the hoisted `/app/node_modules` from `/app/backend`.

The root `.dockerignore` from [frontend-image](frontend-image.md) already leaves out `**/node_modules`, `**/.env` and `**/.env.*`, so neither reaches this build. `dotenv` finds no `.env` in the image and the variables come from compose's `env_file`, as today.

`Jenkinsfile`: `docker build -t $BACK_IMAGE_NAME:$IMAGE_TAG -f ./backend/Dockerfile.back .`

`backend/package-lock.json` is deleted. Dependabot's `npm` entry for `/` then covers every dependency the backend image installs. Its `docker` entry for `/backend` stays, because it reads the Dockerfile's `FROM`.

## Acceptance criteria

- **AC-1:** Given `backend/package-lock.json`, when the harness test checks for it, then it doesn't exist, and the root `package-lock.json` has a `backend` workspace entry. Proof: `harness/backend-image.test.js`
- **AC-2:** Given `backend/Dockerfile.back`, when the harness test parses it, then it copies the root `package.json` and `package-lock.json`, runs `npm ci` with `--workspace backend` and `--omit=dev`, and has no `npm install`. Proof: `harness/backend-image.test.js`
- **AC-3:** Given `backend/Dockerfile.back`, when the harness test parses it, then it has no `COPY . .` and no `COPY` of the whole build context, and its last `WORKDIR` is `/app/backend` with `CMD ["node", "app.js"]`. Proof: `harness/backend-image.test.js`
- ~~**AC-4:** Given `Jenkinsfile`, when the harness test reads it, then the `docker build` that uses `backend/Dockerfile.back` ends with the root context `.`, not `./backend`.~~ Dropped: [image-pipeline](image-pipeline.md) removes Jenkins; its AC-2 checks the root context in `.github/workflows/images.yml`.
- **AC-5:** Given the root `.dockerignore`, when the harness test reads it, then it lists `**/node_modules`, `**/.env` and `**/.env.*`. Proof: `harness/backend-image.test.js`
- **AC-6:** Given a machine with Docker and a `backend/.env` file present, when a human runs `docker build -f backend/Dockerfile.back -t portfolio-backend:test . && docker run --rm portfolio-backend:test sh -c 'ls -a /app/backend; node -e "require(\"express\"); require(\"pg\"); console.log(\"deps ok\")"'`, then the build exits 0, the listing has `app.js` and no `.env` or `node_modules`, and the last line is `deps ok`. Live procedure.
- **AC-7:** Given that image, when a human runs `docker run --rm portfolio-backend:test sh -c 'ls /app/node_modules | grep -cx -e vite -e eslint -e react'`, then it prints `0` (no frontend or dev dependencies). Live procedure.
- **AC-8:** Given a deploy from `master` after merge, when a human runs `curl -s -o /dev/null -w '%{http_code}' https://samuelbush.me/api/blog`, then it prints `200`. Live procedure, after merge.

## Open questions

- Keep a `backend/.dockerignore` as a second guard? Default: no. With the root context, Docker reads only the root `.dockerignore`, so a second file would never apply.
- Run as the `node` user instead of root? Default: no, out of scope; a later issue.
- Use `npm ci` with `--workspace backend` or a pruned copy of the lockfile? Default: `--workspace backend --omit=dev`. It installs only the backend's runtime dependencies at the root lockfile's versions, with no extra tooling.

## Decisions

- 2026-12-10: Spec approved as drafted, with the default answers to the open questions, by the repo owner.

## Dependencies

- [frontend-image](frontend-image.md) (PR #175): adds the root `.dockerignore` this build relies on. Merge it first.

## Results
