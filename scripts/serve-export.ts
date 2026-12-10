/**
 * Serves the built `out/` folder on 127.0.0.1 for the Playwright suite (npm run test:e2e), the way
 * a static host does (scripts/export-server.ts). Dev-only; never used in production.
 */
import { startExportServer } from "./export-server";

const DEFAULT_PORT = 4317;
const PORT = Number(process.env.E2E_PORT ?? DEFAULT_PORT);

startExportServer(PORT).then(
  (server) => process.stdout.write(`Serving out/ at ${server.origin}/\n`),
  (error: unknown) => {
    process.stderr.write(`serve-export: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  },
);
