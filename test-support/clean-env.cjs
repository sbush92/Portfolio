// Environment for tests that spawn git or repo scripts. Git exports GIT_DIR,
// GIT_INDEX_FILE, ... to hooks (and always in linked worktrees), and CI sets
// GITHUB_* event variables. Inherited, they make a test's temporary repo act
// on the real one. Always spawn with `env: cleanEnv()`.
// Spec: docs/specs/test-pyramid.md
const GITHUB_VARS = new Set([
  "GITHUB_EVENT_NAME",
  "GITHUB_EVENT_PATH",
  "GITHUB_OUTPUT",
  "GITHUB_ENV",
  "GITHUB_STATE",
]);

function cleanEnv(env = process.env) {
  return Object.fromEntries(
    Object.entries(env).filter(
      ([name]) => !name.startsWith("GIT_") && !GITHUB_VARS.has(name),
    ),
  );
}

module.exports = { cleanEnv };
