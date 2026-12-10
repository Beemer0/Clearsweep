/**
 * Dev-only: downloads one public OEM document into .sources/ (git-ignored) so its quotes can be
 * checked with scripts/check-quotes.ts. The download is untrusted data: never open it with
 * anything that runs code, never commit it. See docs/CONTENT-WORKFLOW.md and src/lib/research/download.ts.
 *
 *   npm run fetch:source -- <https-url> [file-name]
 */
import path from "node:path";
import { SOURCES_DIR, downloadSource, parseSourceUrl, saveSource, sourceFileName } from "../src/lib/research/download";

const USAGE = "usage: npm run fetch:source -- <https-url> [file-name]";

async function fetchSource(args: readonly string[]): Promise<string[]> {
  const [value, name] = args;
  if (value === undefined || args.length > 2 || value.startsWith("-")) throw new Error(USAGE);
  const url = parseSourceUrl(value);
  const source = await downloadSource(url);
  const dir = path.resolve(process.cwd(), SOURCES_DIR);
  const saved = saveSource(dir, sourceFileName(url, name, source.kind), source);
  const shown = (file: string) => path.relative(process.cwd(), file);
  const textFile = shown(saved.file).replace(/\.pdf$/, ".txt");
  return [
    `Saved ${shown(saved.file)}: ${source.kind}, ${source.size} bytes, sha256 ${source.sha256}`,
    `Provenance in ${shown(saved.sidecar)} (accessed ${source.accessedDate})`,
    ...(source.finalUrl === source.url ? [] : [`Redirected to ${source.finalUrl}: cite the URL the OEM publishes`]),
    ...(source.kind === "pdf" ? [`Next: pdftotext -layout "${shown(saved.file)}" "${textFile}"`] : []),
    ...(source.kind === "binary"
      ? [`Not a PDF, HTML or plain-text response (${source.contentType ?? "no content type"}): saved as inert .bin; do not open it`]
      : []),
  ];
}

fetchSource(process.argv.slice(2))
  .then((lines) => process.stdout.write(`${lines.join("\n")}\n`))
  .catch((error: unknown) => {
    process.stderr.write(`fetch-source: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
