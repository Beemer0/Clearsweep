/**
 * A static host for the built `out/` folder, for the Playwright suite only: folder URLs serve their
 * index.html, a folder without its trailing slash redirects, unknown paths get 404.html. Dev-only;
 * never used in production. scripts/serve-export.ts runs one for the whole suite; the offline test
 * starts its own so it can stop it, which cuts the network the same way in every engine.
 */
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";

export const EXPORT_ROOT = path.resolve(process.cwd(), "out");
const HOST = "127.0.0.1";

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

export interface ExportServer {
  /** `http://127.0.0.1:<port>`, no trailing slash. */
  readonly origin: string;
  /** Stops listening and drops open keep-alive connections, so the next request fails. Safe to call twice. */
  readonly close: () => Promise<void>;
}

/** The file inside root for a URL path, or null when the path escapes root or does not exist. */
function resolveFile(root: string, urlPath: string): string | null {
  const target = path.resolve(root, `.${path.posix.normalize(urlPath)}`);
  if (target !== root && !target.startsWith(`${root}${path.sep}`)) return null;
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

function handler(root: string, onRequest: (urlPath: string) => void) {
  return (request: http.IncomingMessage, response: http.ServerResponse) => {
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
    onRequest(urlPath);
    const headOnly = request.method === "HEAD";
    const file = resolveFile(root, urlPath);
    if (file !== null && !urlPath.endsWith("/") && file.endsWith(`${path.sep}index.html`) && !urlPath.endsWith("index.html")) {
      response.writeHead(301, { Location: `${url.pathname}/${url.search}` }).end();
      return;
    }
    if (file !== null) {
      send(response, 200, file, headOnly);
      return;
    }
    const notFound = path.join(root, "404.html");
    if (fs.existsSync(notFound)) send(response, 404, notFound, headOnly);
    else response.writeHead(404).end();
  };
}

/**
 * Serves root on 127.0.0.1; port 0 picks a free port. Rejects when root is missing or the port is taken.
 * onRequest hears the path of each request, for tests of what a visit downloads.
 */
export function startExportServer(port: number, root: string = EXPORT_ROOT, onRequest: (urlPath: string) => void = () => undefined): Promise<ExportServer> {
  if (!fs.existsSync(root)) return Promise.reject(new Error(`${root} not found; run npm run build first`));
  const server = http.createServer(handler(root, onRequest));
  let closed: Promise<void> | null = null;
  const close = () => {
    closed ??= new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
    return closed;
  };
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, HOST, () => {
      const { port: bound } = server.address() as AddressInfo;
      resolve({ origin: `http://${HOST}:${bound}`, close });
    });
  });
}
