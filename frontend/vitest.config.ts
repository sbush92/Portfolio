// Unit tier for the frontend: Vitest + jsdom + React Testing Library.
// Spec: docs/specs/test-pyramid.md
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    // Fails any connection to a non-loopback host.
    setupFiles: ["../test-support/network-guard.cjs"],
    restoreMocks: true,
  },
});
