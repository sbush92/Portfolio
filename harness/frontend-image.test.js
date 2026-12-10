const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { readText, readYaml, exists } = require("./helpers");

/**
 * Split a Dockerfile into stages. Each stage is { from, lines }, where `from`
 * is the FROM line and `lines` are the instruction lines that follow it.
 * Comments and blank lines are dropped; `\` continuations are joined.
 */
function dockerStages(text) {
  const joined = text.replace(/\\\r?\n/g, " ");
  const lines = joined
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  const stages = [];
  for (const line of lines) {
    if (/^FROM\s/i.test(line)) stages.push({ from: line, lines: [] });
    else if (stages.length) stages.at(-1).lines.push(line);
  }
  return stages;
}

/** The body of the first `location <path> { … }` block in an nginx config. */
function nginxLocation(conf, locationPath) {
  const escaped = locationPath.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const match = conf.match(
    new RegExp(`location\\s+${escaped}\\s*\\{([^}]*)\\}`),
  );
  return match ? match[1] : null;
}

describe("frontend-image", () => {
  const stages = () => dockerStages(readText("Dockerfile.front"));

  it("AC-1: Dockerfile.front has a node:26-alpine build stage that installs and builds the frontend", () => {
    const build = stages().find((stage) =>
      /^FROM\s+node:26-alpine\s+AS\s+build$/i.test(stage.from),
    );
    assert.ok(build, "expected a `FROM node:26-alpine AS build` stage");
    const runs = build.lines.filter((line) => /^RUN\s/i.test(line));
    assert.ok(
      runs.some((line) => /\bnpm ci\b/.test(line)),
      "build stage should run npm ci",
    );
    assert.ok(
      runs.some((line) => /\bnpm run build --workspace frontend\b/.test(line)),
      "build stage should run npm run build --workspace frontend",
    );
  });

  it("AC-2: the final stage is nginx:alpine, copies only dist from the build stage, and no frontend source", () => {
    const all = stages();
    const final = all.at(-1);
    assert.match(final.from, /^FROM\s+nginx:alpine$/i);
    const copies = final.lines.filter((line) => /^COPY\s/i.test(line));
    assert.ok(
      copies.some((line) =>
        /^COPY\s+--from=build\s+\/app\/frontend\/dist\/?\s+\/usr\/share\/nginx\/html\/?$/i.test(
          line,
        ),
      ),
      "final stage should copy /app/frontend/dist from build to /usr/share/nginx/html",
    );
    for (const line of copies) {
      if (/--from=/i.test(line)) continue;
      assert.doesNotMatch(
        line,
        /\s\.?\/?frontend\b/,
        `final stage copies frontend source from the build context: ${line}`,
      );
    }
  });

  it("AC-3: nginx falls back to index.html, and Dockerfile.front installs the config", () => {
    const root = nginxLocation(readText("nginx/default.conf"), "/");
    assert.ok(root, "expected a `location /` block");
    assert.match(root, /try_files\s+\$uri\s+\$uri\/\s+\/index\.html\s*;/);
    const final = stages().at(-1);
    assert.ok(
      final.lines.some((line) =>
        /^COPY\s+\.?\/?nginx\/default\.conf\s+\/etc\/nginx\/conf\.d\/default\.conf$/i.test(
          line,
        ),
      ),
      "final stage should copy nginx/default.conf to /etc/nginx/conf.d/default.conf",
    );
  });

  it("AC-4: nginx proxies /api/ to the backend service, looked up per request, with the prefix stripped", () => {
    const api = nginxLocation(readText("nginx/default.conf"), "/api/");
    assert.ok(api, "expected a `location /api/` block");
    assert.match(api, /resolver\s+127\.0\.0\.11\b[^;]*;/);
    assert.match(api, /set\s+\$backend\s+backend:8080;/);
    assert.match(api, /rewrite\s+\^\/api\/\(\.\*\)\$\s+\/\$1\s+break;/);
    assert.match(api, /proxy_pass\s+http:\/\/\$backend;/);
    const compose = readYaml("docker-compose.yml");
    assert.ok(
      compose.services?.backend,
      "docker-compose.yml should define a backend service",
    );
  });

  it("AC-5: the root .dockerignore keeps dependencies, builds, git and env files out", () => {
    assert.ok(exists(".dockerignore"), "expected a root .dockerignore");
    const entries = readText(".dockerignore")
      .split(/\r?\n/)
      .map((line) => line.trim());
    for (const entry of [
      "**/node_modules",
      "**/dist",
      ".git",
      "**/.env",
      "**/.env.*",
    ]) {
      assert.ok(entries.includes(entry), `.dockerignore should list ${entry}`);
    }
  });
});
