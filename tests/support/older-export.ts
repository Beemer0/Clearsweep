import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyContentSecurityPolicy } from "@/lib/build/csp";
import { listFiles } from "@/lib/build/files";
import { applyPrecacheManifest } from "@/lib/build/precache";

/**
 * An earlier build of the site, made from the current export: the same pages under another data
 * version, with every hashed script and stylesheet under another name. That is what the host replaces
 * on a deploy, and what a returning visitor still has saved. With `sameCode` the scripts and
 * stylesheets keep their names, as on a deploy of new content only.
 */
export interface OlderExport {
  readonly root: string;
  readonly dataVersion: string;
  readonly remove: () => void;
}

const OLDER_DATA_VERSION = "2020-01-01+0000000";
const CHUNK_FOLDER = "_next/static/chunks";
const REWRITTEN = /\.(?:html|txt|js|css)$/;
const FOOTER_VERSION = /Data as of (?:<!-- -->)?([^\s<]+)/;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const olderName = (name: string) => `older-${name}`;

export function dataVersionOf(root: string): string {
  const version = FOOTER_VERSION.exec(fs.readFileSync(path.join(root, "index.html"), "utf8"))?.[1];
  if (version === undefined) throw new Error(`no data version in the footer of ${root}`);
  return version;
}

export function makeOlderExport(source: string, { sameCode = false }: { readonly sameCode?: boolean } = {}): OlderExport {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "clearsweep-older-"));
  fs.cpSync(source, root, { recursive: true });

  const chunks = path.join(root, ...CHUNK_FOLDER.split("/"));
  const names = fs.readdirSync(chunks);
  const renamed = sameCode ? (name: string) => name : olderName;
  for (const name of names) fs.renameSync(path.join(chunks, name), path.join(chunks, renamed(name)));

  const currentVersion = dataVersionOf(source);
  const anyChunk = new RegExp(names.map(escapeRegExp).join("|"), "g");
  for (const file of listFiles(root).filter((candidate) => REWRITTEN.test(candidate))) {
    const text = fs.readFileSync(file, "utf8");
    fs.writeFileSync(file, text.replace(anyChunk, renamed).replaceAll(currentVersion, OLDER_DATA_VERSION));
  }
  applyContentSecurityPolicy(root);
  applyPrecacheManifest(root);

  return { root, dataVersion: OLDER_DATA_VERSION, remove: () => fs.rmSync(root, { recursive: true, force: true }) };
}
