const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { readText, readYaml, exists } = require("./helpers");

/** Dockerfile instructions, with comments and blank lines dropped. */
function instructions(dockerfile) {
  return dockerfile
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const [op, ...rest] = line.split(/\s+/);
      return { op: op.toUpperCase(), args: rest.join(" ") };
    });
}

/** Stages: [{ from, name, steps }] split at each FROM. */
function stages(dockerfile) {
  const result = [];
  for (const step of instructions(dockerfile)) {
    if (step.op === "FROM") {
      const m = /^(\S+)(?:\s+AS\s+(\S+))?$/i.exec(step.args);
      result.push({ from: m[1], name: m[2], steps: [] });
    } else {
      assert.ok(result.length, `${step.op} before any FROM`);
      result.at(-1).steps.push(step);
    }
  }
  return result;
}

/** Directives inside `location <path> { … }` of an nginx config. */
function locationBody(conf, path) {
  const escaped = path.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const m = new RegExp(`location\\s+${escaped}\\s*\\{([^}]*)\\}`).exec(conf);
  return m?.[1].replace(/\s+/g, " ").trim();
}

describe("frontend-image", () => {
  const dockerfile = readText("Dockerfile.front");
  const all = stages(dockerfile);
  const build = all.find((s) => s.name === "build");
  const final = all.at(-1);

  it("AC-1: a node:26-alpine build stage runs npm ci and the frontend build; the last stage is nginx:alpine", () => {
    assert.ok(build, "no stage named `build`");
    assert.equal(build.from, "node:26-alpine");
    const runs = build.steps.filter((s) => s.op === "RUN").map((s) => s.args);
    assert.ok(
      runs.some((r) => /^npm ci\b/.test(r)),
      `build stage has no \`npm ci\`: ${runs.join(" | ")}`,
    );
    assert.ok(
      runs.some((r) => r === "npm run build --workspace frontend"),
      `build stage has no \`npm run build --workspace frontend\`: ${runs.join(" | ")}`,
    );
    assert.equal(final.from, "nginx:alpine");
  });

  it("AC-2: the final stage copies only frontend/dist from the build stage, never frontend/ source", () => {
    const copies = final.steps.filter((s) => s.op === "COPY");
    assert.ok(
      copies.some(
        (c) =>
          c.args === "--from=build /app/frontend/dist/ /usr/share/nginx/html/",
      ),
      `no COPY --from=build /app/frontend/dist/ /usr/share/nginx/html/: ${copies.map((c) => c.args).join(" | ")}`,
    );
    for (const c of final.steps.filter(
      (s) => s.op === "COPY" || s.op === "ADD",
    )) {
      const words = c.args.split(/\s+/);
      if (words.some((w) => w.startsWith("--from="))) continue;
      const sources = words.filter((w) => !w.startsWith("--")).slice(0, -1);
      for (const src of sources) {
        assert.ok(
          !/^(\.\/)?frontend(\/|$)/.test(src),
          `final stage copies frontend source: ${c.op} ${c.args}`,
        );
      }
    }
  });

  it("AC-3: the build stage's Node major equals .nvmrc", () => {
    const major = /^node:(\d+)/.exec(build.from)?.[1];
    assert.equal(major, readText(".nvmrc").trim());
  });

  it("AC-4: nginx falls back to index.html, and the image installs that config", () => {
    assert.ok(exists("nginx/default.conf"), "nginx/default.conf is missing");
    const conf = readText("nginx/default.conf");
    assert.match(
      locationBody(conf, "/") ?? "",
      /try_files \$uri \$uri\/ \/index\.html;/,
    );
    assert.ok(
      final.steps.some(
        (s) =>
          s.op === "COPY" &&
          s.args === "nginx/default.conf /etc/nginx/conf.d/default.conf",
      ),
      "final stage doesn't COPY nginx/default.conf /etc/nginx/conf.d/default.conf",
    );
  });

  it("AC-5: /api/ is proxied to backend:8080, looked up per request, with the prefix stripped, and backend is a compose service on 8080", () => {
    const conf = exists("nginx/default.conf")
      ? readText("nginx/default.conf")
      : "";
    const api = locationBody(conf, "/api/") ?? "";
    for (const directive of [
      /resolver 127\.0\.0\.11\b[^;]*;/,
      /set \$backend backend:8080;/,
      /rewrite \^\/api\/\(\.\*\)\$ \/\$1 break;/,
      /proxy_pass http:\/\/\$backend;/,
    ]) {
      assert.match(api, directive);
    }
    const backend = readYaml("docker-compose.yml").services?.backend;
    assert.ok(backend, "docker-compose.yml has no `backend` service");
    assert.ok(
      (backend.ports ?? []).some((p) => String(p).endsWith(":8080")),
      "backend service doesn't expose 8080",
    );
  });

  it("AC-6: .dockerignore keeps node_modules, dist, .git and .env files out of the context", () => {
    assert.ok(exists(".dockerignore"), ".dockerignore is missing");
    const lines = readText(".dockerignore")
      .split("\n")
      .map((l) => l.trim());
    for (const pattern of [
      "**/node_modules",
      "frontend/dist",
      ".git",
      "**/.env",
      "**/.env.*",
    ]) {
      assert.ok(lines.includes(pattern), `.dockerignore lacks ${pattern}`);
    }
  });
});
