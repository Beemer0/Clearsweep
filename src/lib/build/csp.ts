import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { listExportFiles } from "@/lib/build/files";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

/**
 * Content-Security-Policy for the static export (CLAUDE.md, static-export rules).
 *
 * A static host cannot be relied on to send headers, so the policy is a `<meta>` tag. Next.js
 * inlines each page's RSC payload as `<script>` elements whose text differs per page, so the
 * policy is written after `next build`: one per page, allowing that page's inline scripts by
 * SHA-256 hash. Only known inline script shapes are hashed (Next's payload and bootstrap, and
 * the exact theme script); any other inline script fails the build instead of being allowed.
 *
 * A `<meta>` policy cannot carry `frame-ancestors`, `report-uri` or `sandbox`, and does not cover
 * non-HTML files (sw.js, icon.svg) or a host's own error pages. A host that can set headers
 * should also send `frame-ancestors 'none'`.
 */

interface InlineScript {
  readonly attributes: string;
  readonly body: string;
}

const SCRIPT_ELEMENT = /<script\b([^>]*)>([\s\S]*?)<\/script(?:[\s/][^>]*)?>/gi;
const SRC_ATTRIBUTE = /(?:^|\s)src\s*=/i;
const CHARSET_META = /<meta\s+charset\s*=\s*["']?utf-8["']?\s*\/?>/i;
const CSP_META = /<meta\s+http-equiv\s*=\s*["']Content-Security-Policy["'][^>]*>/gi;
const META_CONTENT = /\scontent\s*=\s*"([^"]*)"/i;
const FIRST_SCRIPT = /<script\b/i;
const INLINE_STYLE = /<style\b|<[a-z][^>]*\sstyle\s*=/i;
const PREVIEW_LENGTH = 40;

/** Inline script shapes Next.js 16 (Turbopack) writes into exported pages. Extend only for Next's own. */
const NEXT_INLINE_SCRIPT_PREFIXES: readonly string[] = [
  "self.__next_f.push([", // RSC payload chunk
  "(self.__next_f=self.__next_f||[]).push([", // RSC payload start
  '(globalThis["TURBOPACK"] || (globalThis["TURBOPACK"] = [])).push(', // chunk bootstrap
];

function inlineScripts(html: string): InlineScript[] {
  return [...html.matchAll(SCRIPT_ELEMENT)]
    .map(([, attributes = "", body = ""]) => ({ attributes, body }))
    .filter((script) => !SRC_ATTRIBUTE.test(script.attributes));
}

/** The browser hashes script text after the HTML parser has turned CRLF and CR into LF. */
function hashSource(body: string): string {
  const text = body.replace(/\r\n?/g, "\n");
  return `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
}

function preview({ attributes, body }: InlineScript): string {
  return `<script${attributes}>${body.slice(0, PREVIEW_LENGTH)}`;
}

function isRecognized({ body }: InlineScript): boolean {
  return body === THEME_INIT_SCRIPT || NEXT_INLINE_SCRIPT_PREFIXES.some((prefix) => body.startsWith(prefix));
}

/** `'sha256-…'` sources for every inline `<script>` in the page, in document order, without repeats. */
export function inlineScriptHashes(html: string): string[] {
  return [...new Set(inlineScripts(html).map((script) => hashSource(script.body)))];
}

/** Previews of inline scripts that are neither Next's own nor the exact theme script. */
export function unrecognizedInlineScripts(html: string): string[] {
  return inlineScripts(html).filter((script) => !isRecognized(script)).map(preview);
}

/** Same origin only; inline scripts only by hash; no plugins, frames or form posts (the app has none). */
export function buildContentSecurityPolicy(scriptHashes: readonly string[]): string {
  return [
    "default-src 'self'",
    ["script-src 'self'", ...scriptHashes].join(" "),
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join("; ");
}

/**
 * Puts the policy in a `<meta>` right after `<meta charset>`, replacing any earlier policy.
 * A `<meta>` policy only covers what follows it, so this throws if a script comes first.
 */
export function injectContentSecurityPolicy(html: string, policy: string): string {
  const withoutPolicy = html.replace(CSP_META, "");
  const charset = CHARSET_META.exec(withoutPolicy);
  if (charset === null) throw new Error("no <meta charset> to place the Content-Security-Policy after");
  const insertAt = charset.index + charset[0].length;
  const firstScript = FIRST_SCRIPT.exec(withoutPolicy);
  if (firstScript !== null && firstScript.index < insertAt) {
    throw new Error("a <script> comes before <meta charset>, so the Content-Security-Policy would not cover it");
  }
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}"/>`;
  return `${withoutPolicy.slice(0, insertAt)}${meta}${withoutPolicy.slice(insertAt)}`;
}

/** What is wrong with an exported page's policy; empty when it is complete. */
export function findPolicyProblems(html: string): string[] {
  const metas = [...html.matchAll(CSP_META)];
  const [meta] = metas;
  if (metas.length !== 1 || meta === undefined) return [`expected 1 Content-Security-Policy meta, found ${metas.length}`];
  const allowed = new Set((META_CONTENT.exec(meta[0])?.[1] ?? "").split(/[\s;]+/));
  const firstScript = FIRST_SCRIPT.exec(html);
  return [
    ...(firstScript !== null && firstScript.index < meta.index ? ["a <script> comes before the Content-Security-Policy meta"] : []),
    ...inlineScripts(html)
      .filter((script) => !allowed.has(hashSource(script.body)))
      .map((script) => `inline script not allowed by the policy: ${preview(script)}`),
    ...unrecognizedInlineScripts(html).map((script) => `unrecognized inline script ${script}`),
    ...(INLINE_STYLE.test(html) ? ["inline style attribute or <style> tag (blocked by the policy)"] : []),
  ];
}

function htmlFilesIn(outDir: string): string[] {
  const files = listExportFiles(outDir).filter((file) => file.endsWith(".html"));
  if (files.length === 0) throw new Error(`no HTML files in ${outDir}`);
  return files;
}

/** Strict decoding, so a file is never rewritten with replacement characters. */
function readUtf8(file: string): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(file));
  } catch (error) {
    throw new Error("not valid UTF-8; refusing to rewrite it", { cause: error });
  }
}

function protectPage(html: string): string {
  const unrecognized = unrecognizedInlineScripts(html);
  if (unrecognized.length > 0) {
    throw new Error(`unrecognized inline script ${unrecognized.join(", ")}. Only Next.js's own inline scripts and the theme script are allowed`);
  }
  return injectContentSecurityPolicy(html, buildContentSecurityPolicy(inlineScriptHashes(html)));
}

/** Problems with the policy of every HTML file in the export, each prefixed with its path. */
export function checkExportPolicies(outDir: string): string[] {
  return htmlFilesIn(outDir).flatMap((file) =>
    findPolicyProblems(readUtf8(file)).map((problem) => `${path.relative(outDir, file)}: ${problem}`),
  );
}

/** Writes a per-page policy into every HTML file of the export, then checks the result. Returns the page count. */
export function applyContentSecurityPolicy(outDir: string): number {
  const files = htmlFilesIn(outDir);
  for (const file of files) {
    try {
      fs.writeFileSync(file, protectPage(readUtf8(file)));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`${path.relative(outDir, file)}: ${reason}`, { cause: error });
    }
  }
  const problems = checkExportPolicies(outDir);
  if (problems.length > 0) throw new Error(`Content-Security-Policy check failed:\n${problems.join("\n")}`);
  return files.length;
}
