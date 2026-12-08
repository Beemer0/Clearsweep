import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { flattenSegmentDirs } from "@/lib/build/flatten-segments";

const roots: string[] = [];

function makeOut(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "clearsweep-out-"));
  roots.push(root);
  for (const [relative, text] of Object.entries(files)) {
    const target = path.join(root, ...relative.split("/"));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  }
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe("flattenSegmentDirs", () => {
  it("moves nested segment files to dot-joined names and removes the folders", () => {
    const out = makeOut({
      "baselines/suv/index.html": "<html>",
      "baselines/suv/__next._tree.txt": "tree",
      "baselines/suv/__next.baselines/$d$bodyType/__PAGE__.txt": "page",
      "vehicles/a/b/c/__next.vehicles/$d$make/$d$model/$d$gen/__PAGE__.txt": "vehicle",
    });

    expect(flattenSegmentDirs(out)).toBe(2);
    expect(fs.readFileSync(path.join(out, "baselines/suv/__next.baselines.$d$bodyType.__PAGE__.txt"), "utf8")).toBe("page");
    expect(fs.readFileSync(path.join(out, "vehicles/a/b/c/__next.vehicles.$d$make.$d$model.$d$gen.__PAGE__.txt"), "utf8")).toBe("vehicle");
    expect(fs.existsSync(path.join(out, "baselines/suv/__next.baselines"))).toBe(false);
    expect(fs.readFileSync(path.join(out, "baselines/suv/__next._tree.txt"), "utf8")).toBe("tree");
  });

  it("leaves an already flat export alone", () => {
    const out = makeOut({ "index.html": "<html>", "__next.__PAGE__.txt": "page" });

    expect(flattenSegmentDirs(out)).toBe(0);
    expect(fs.existsSync(path.join(out, "__next.__PAGE__.txt"))).toBe(true);
  });

  it("does nothing when there is no export yet", () => {
    expect(flattenSegmentDirs(path.join(os.tmpdir(), "clearsweep-missing-out"))).toBe(0);
  });
});
