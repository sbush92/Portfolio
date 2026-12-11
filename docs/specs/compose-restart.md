---
status: approved
phase: feature
packages: [root]
---

# Compose restart policy

## Problem

`docker-compose.yml` sets no `restart:` policy, so after the web server reboots (power cut, Proxmox update, Docker upgrade) neither container starts again. Once samuelbush.me is served from the home lab instead of GitHub Pages, every reboot takes the site down until someone runs `docker compose up -d` by hand.

## Scope

In:

- `docker-compose.yml`: `restart: unless-stopped` on the `frontend` and `backend` services;
- a harness test for it;
- the spec index.

Out:

- **`cloudflared` and the Cloudflare Tunnel.** Part of the cutover plan; a later spec adds the service with the same policy.
- **`compose.smoke.yml` and `compose.test.yml`.** Throwaway stacks; they should not come back after a reboot.
- **Health checks.** Later, if wanted.

## Behaviour

Both production services carry `restart: unless-stopped`. Docker starts them again when the daemon starts (after a reboot) and when a container exits, unless someone stopped it on purpose with `docker compose stop`. The deploy (`docker compose up -d` in `images.yml`) is unchanged.

## Acceptance criteria

- **AC-1:** Given `docker-compose.yml`, when the harness test parses it, then the `frontend` and `backend` services both have `restart: unless-stopped`. Proof: `harness/compose-restart.test.js`
- **AC-2:** Given this change is deployed, when the web server reboots, then `docker compose ps` in `DEPLOY_PATH` lists both services as running and `curl -s -o /dev/null -w '%{http_code}' http://localhost/api/blog` on the server prints `200`, with no manual step. Live procedure, after merge and the first green deploy.

## Open questions

- `unless-stopped` or `always`? Default: `unless-stopped`, so a deliberate `docker compose stop` stays stopped across a reboot.

## Decisions

- 2026-12-11: Add `restart: unless-stopped` to both production services, by the repo owner (Sam, in the cutover-plan thread).

## Dependencies

- [image-pipeline](image-pipeline.md): the deploy that puts this file on the server.

## Results

Live-procedure results, recorded after merge.
