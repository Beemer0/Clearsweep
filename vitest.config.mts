import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromRoot = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": fromRoot("./src"),
      // `server-only` throws outside Next's react-server build; tests stub it.
      "server-only": fromRoot("./tests/support/server-only-stub.ts"),
    },
  },
  test: {
    environment: "node",
    // next/link reads trailingSlash from this build-time variable; match next.config.ts.
    env: { __NEXT_TRAILING_SLASH: "true" },
    // Component tests (*.test.tsx) opt into jsdom with a @vitest-environment docblock.
    include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.ts"],
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
});
