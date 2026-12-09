// Scans files for credential shapes. Used by harness/credentials.test.js.
// A finding names the file, line and kind, never the matched text.
// Spec: docs/specs/guardrails.md
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const { repoRoot, readText } = require("./helpers");

const SHAPES = [
  ["GitHub classic token", /\bghp_[A-Za-z0-9]{36}\b/],
  ["GitHub OAuth token", /\bgho_[A-Za-z0-9]{36}\b/],
  ["GitHub user-to-server token", /\bghu_[A-Za-z0-9]{36}\b/],
  ["GitHub server-to-server token", /\bghs_[A-Za-z0-9]{36}\b/],
  ["GitHub refresh token", /\bghr_[A-Za-z0-9]{36}\b/],
  ["GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{22,}/],
  ["Anthropic key", /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ["AWS access key", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
];

// A URL that carries a password: the scheme, then user, colon, password, an at sign and the host.
const URL_PASSWORD = /[a-z][a-z0-9+.-]*:\/\/[^\s:/@'"`]+:([^\s/@'"`]+)@/gi;

/** Passwords that are not secrets: the throwaway test database's. */
function knownTestPasswords() {
  const compose = readText("compose.test.yml");
  return new Set(
    [...compose.matchAll(/POSTGRES_PASSWORD:\s*(\S+)/g)].map((m) => m[1]),
  );
}

function isPlaceholder(password, allowed) {
  return /^\$\{.*\}$/.test(password) || allowed.has(password);
}

/** Findings in one text: [{ line, kind }]. */
function scanText(text, allowed = knownTestPasswords()) {
  const findings = [];
  text.split("\n").forEach((line, i) => {
    for (const [kind, re] of SHAPES) {
      if (re.test(line)) findings.push({ line: i + 1, kind });
    }
    for (const m of line.matchAll(URL_PASSWORD)) {
      if (!isPlaceholder(m[1], allowed)) {
        findings.push({ line: i + 1, kind: "URL password" });
      }
    }
  });
  return findings;
}

const isBinary = (buffer) => buffer.subarray(0, 8000).includes(0);

/** Findings in files (absolute paths): [{ file, line, kind }]. Skips binaries. */
function scanFiles(files) {
  const allowed = knownTestPasswords();
  return files.flatMap((file) => {
    const buffer = fs.readFileSync(file);
    if (isBinary(buffer)) return [];
    return scanText(buffer.toString("utf8"), allowed).map((f) => ({
      file,
      ...f,
    }));
  });
}

/** Tracked files (repo-relative), minus lockfiles and deleted files. */
function trackedFiles() {
  const r = spawnSync("git", ["ls-files", "-z"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  if (r.status !== 0) throw new Error(`git ls-files failed: ${r.stderr}`);
  return r.stdout
    .split("\0")
    .filter(Boolean)
    .filter((f) => !/(^|\/)package-lock\.json$/.test(f))
    .filter((f) => fs.existsSync(`${repoRoot}/${f}`));
}

module.exports = { scanText, scanFiles, trackedFiles };
