import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { RawContentFile } from "@/lib/content/types";

const created: string[] = [];

/** Writes `files` (JSON data, or raw text when `data` is a string) under a fresh temp content root. */
export function writeContentTree(files: readonly RawContentFile[]): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "clearsweep-content-"));
  created.push(root);
  for (const file of files) {
    const target = path.join(root, ...file.relPath.split("/"));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const text = typeof file.data === "string" ? file.data : JSON.stringify(file.data, null, 2);
    fs.writeFileSync(target, text, "utf8");
  }
  return root;
}

export function removeContentTrees(): void {
  for (const root of created.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
