import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach } from "vitest";

type Files = Readonly<Record<string, string | Buffer>>;

const toPath = (root: string, relative: string) => path.join(root, ...relative.split("/"));

/**
 * Temporary static-export folders for build-step tests. Call inside a `describe`:
 * every folder made in a test is removed after it.
 */
export function useTempExports(prefix: string) {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
  });

  const write = (root: string, relative: string, contents: string | Buffer) => {
    const target = toPath(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  };

  const makeOut = (files: Files): string => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    roots.push(root);
    for (const [relative, contents] of Object.entries(files)) write(root, relative, contents);
    return root;
  };

  const read = (root: string, relative: string) => fs.readFileSync(toPath(root, relative), "utf8");

  return { makeOut, read, write };
}
