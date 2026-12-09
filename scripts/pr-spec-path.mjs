// Finds the spec a PR names, for the AI review workflow. Spec: docs/specs/pr-loop.md
//
// The PR body is untrusted text. It arrives in the PR_BODY environment
// variable and is never printed. Only a path that passes a strict pattern and
// names an existing spec file leaves this script, as `path=<it>` in
// $GITHUB_OUTPUT; otherwise `path=none`.
import fs from "node:fs";

// Lower case, no dots or slashes in the slug: this also rules out README.md,
// _template.md and any "..".
const STRICT = /^docs\/specs\/[a-z0-9][a-z0-9-]*\.md$/;

function isSpec(candidate) {
  if (!STRICT.test(candidate)) return false;
  try {
    return fs.lstatSync(candidate).isFile();
  } catch {
    return false;
  }
}

export function specPath(body) {
  const candidates = String(body ?? "").match(/docs\/specs\/[^\s`'"()<>[\]]+/g);
  for (const raw of candidates ?? []) {
    const candidate = raw.replace(/[.,;:!?]+$/, "");
    if (isSpec(candidate)) return candidate;
  }
  return "none";
}

const output = process.env.GITHUB_OUTPUT;
if (!output) {
  console.error("pr-spec-path: GITHUB_OUTPUT is not set");
  process.exit(1);
}
const found = specPath(process.env.PR_BODY);
fs.appendFileSync(output, `path=${found}\n`);
console.log(`spec: ${found}`);
