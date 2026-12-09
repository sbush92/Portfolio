// Shared Playwright fixture for the end-to-end tier.
// - Every request to a non-loopback origin is aborted and fails the test.
// - /api/blog is answered from the shared blog-post fixture, so no backend
//   or database is needed.
// Specs import { test, expect } from here, never from "@playwright/test".
// Spec: docs/specs/test-pyramid.md
import { test as base, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

// The root package is CommonJS, so Playwright compiles this file to CJS.
const blogPosts = readFileSync(
  path.join(__dirname, "..", "test-support", "fixtures", "blog-posts.json"),
  "utf8",
);

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export const test = base.extend<{ blockedRequests: string[] }>({
  blockedRequests: [
    async ({ page }, use) => {
      const blocked: string[] = [];

      await page.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.protocol.startsWith("http") && !LOOPBACK.has(url.hostname)) {
          blocked.push(url.href);
          await route.abort("blockedbyclient");
          return;
        }
        if (url.pathname === "/api/blog") {
          await route.fulfill({
            contentType: "application/json",
            body: blogPosts,
          });
          return;
        }
        await route.continue();
      });

      await use(blocked);

      expect(
        blocked,
        `e2e tests may only reach loopback; blocked: ${blocked.join(", ")}`,
      ).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
