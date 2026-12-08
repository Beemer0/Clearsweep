/**
 * Serves the built `out/` folder on 127.0.0.1 for the Playwright suite (npm run test:e2e), the way
 * a static host does: folder URLs serve their index.html, a folder without its trailing slash
 * redirects, unknown paths get 404.html. Dev-only; never used in production.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const ROOT = path.resolve(process.cwd(), "out");
const HOST = "127.0.0.1";
const DEFAULT_PORT = 4317;
const PORT = Number(process.env.E2E_PORT ?? DEFAULT_PORT);

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

/** The file inside ROOT for a URL path, or null when the path escapes ROOT or does not exist. */
function resolveFile(urlPath: string): string | null {
  const target = path.resolve(ROOT, `.${path.posix.normalize(urlPath)}`);
  if (target !== ROOT && !target.startsWith(`${ROOT}${path.sep}`)) return null;
  if (!fs.existsSync(target)) return null;
  if (!fs.statSync(target).isDirectory()) return target;
  const index = path.join(target, "index.html");
  return fs.existsSync(index) ? index : null;
}

function send(response: http.ServerResponse, status: number, file: string, headOnly: boolean) {
  const type = CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream";
  response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-cache" });
  if (headOnly) {
    response.end();
    return;
  }
  fs.createReadStream(file)
    .on("error", () => response.destroy())
    .pipe(response);
}

function handle(request: http.IncomingMessage, response: http.ServerResponse) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const url = new URL(request.url ?? "/", `http://${HOST}`);
  let urlPath: string;
  try {
    urlPath = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  const headOnly = request.method === "HEAD";
  const file = resolveFile(urlPath);
  if (file !== null && !urlPath.endsWith("/") && file.endsWith(`${path.sep}index.html`) && !urlPath.endsWith("index.html")) {
    response.writeHead(301, { Location: `${url.pathname}/${url.search}` }).end();
    return;
  }
  if (file !== null) {
    send(response, 200, file, headOnly);
    return;
  }
  const notFound = path.join(ROOT, "404.html");
  if (fs.existsSync(notFound)) send(response, 404, notFound, headOnly);
  else response.writeHead(404).end();
}

if (!fs.existsSync(ROOT)) {
  process.stderr.write(`serve-export: ${ROOT} not found; run npm run build first\n`);
  process.exitCode = 1;
} else {
  http.createServer(handle).listen(PORT, HOST, () => process.stdout.write(`Serving out/ at http://${HOST}:${PORT}/\n`));
}
