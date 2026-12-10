const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { readText, readJson, exists } = require("./helpers");

/** Dockerfile instruction lines: comments and blanks dropped, `\` continuations joined. */
function dockerLines(text) {
  return text
    .replace(/\\\r?\n/g, " ")
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\s+/g, " "))
    .filter((line) => line && !line.startsWith("#"));
}

describe("backend-image", () => {
  const lines = () => dockerLines(readText("backend/Dockerfile.back"));

  it("AC-1: there is no backend lockfile, and the root lockfile has the backend workspace", () => {
    assert.equal(
      exists("backend/package-lock.json"),
      false,
      "backend/package-lock.json should be deleted",
    );
    const lock = readJson("package-lock.json");
    assert.ok(
      lock.packages?.backend,
      "root package-lock.json should have a `backend` workspace entry",
    );
  });

  it("AC-2: Dockerfile.back installs production dependencies from the root lockfile with npm ci", () => {
    const all = lines();
    const copies = all.filter((line) => /^COPY\s/i.test(line));
    assert.ok(
      copies.some(
        (line) =>
          /(^|\s)package\.json(\s|$)/.test(line) &&
          /(^|\s)package-lock\.json(\s|$)/.test(line),
      ),
      "should copy the root package.json and package-lock.json",
    );
    const runs = all.filter((line) => /^RUN\s/i.test(line));
    assert.ok(
      runs.some(
        (line) =>
          /\bnpm ci\b/.test(line) &&
          /--workspace[ =]backend\b/.test(line) &&
          /--omit[ =]dev\b/.test(line),
      ),
      "should run npm ci --workspace backend --omit=dev",
    );
    assert.ok(
      !runs.some((line) => /\bnpm (install|i)\b/.test(line)),
      "should not run npm install",
    );
  });

  it("AC-3: Dockerfile.back copies no whole build context and starts app.js from /app/backend", () => {
    const all = lines();
    for (const line of all.filter((l) => /^(COPY|ADD)\s/i.test(l))) {
      assert.doesNotMatch(
        line,
        /^(COPY|ADD)(\s+--\S+)*\s+\.\/?\s/i,
        `copies the whole build context: ${line}`,
      );
    }
    const workdirs = all.filter((line) => /^WORKDIR\s/i.test(line));
    assert.equal(workdirs.at(-1), "WORKDIR /app/backend");
    assert.ok(
      all.includes('CMD ["node", "app.js"]'),
      'expected CMD ["node", "app.js"]',
    );
  });

  it("AC-4: Jenkinsfile builds the backend image from the root context", () => {
    const builds = readText("Jenkinsfile")
      .split(/\r?\n/)
      .filter(
        (line) => /docker build/.test(line) && /Dockerfile\.back/.test(line),
      );
    assert.equal(builds.length, 1, "expected one backend docker build");
    assert.match(builds[0], /\s\.\s*"\s*$/, "context should be `.`");
    assert.doesNotMatch(builds[0], /\s\.\/backend\s*"\s*$/);
  });

  it("AC-5: the root .dockerignore keeps node_modules and env files out", () => {
    const entries = readText(".dockerignore")
      .split(/\r?\n/)
      .map((line) => line.trim());
    for (const entry of ["**/node_modules", "**/.env", "**/.env.*"]) {
      assert.ok(entries.includes(entry), `.dockerignore should list ${entry}`);
    }
  });
});
