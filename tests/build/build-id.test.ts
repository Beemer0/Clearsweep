import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { codeBuildId } from "@/lib/build/build-id";

let root: string;

const write = (file: string, text: string) => {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
};

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "clearsweep-build-id-"));
  write("src/app/page.tsx", "page");
  write("src/lib/search.ts", "search");
  write("package-lock.json", "{}");
  write("next.config.ts", "config");
  write("content/vehicles/example-make/example-model.json", "{}");
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("codeBuildId", () => {
  it("is the same for the same code, so a page that has not changed is exported byte for byte as before", () => {
    const first = codeBuildId(root, "");

    expect(codeBuildId(root, "")).toBe(first);
    expect(first).toMatch(/^[0-9a-z]{16}$/);
  });

  it("stays the same when only content changes", () => {
    const before = codeBuildId(root, "");
    write("content/vehicles/example-make/example-model.json", '{"voids":[]}');

    expect(codeBuildId(root, "")).toBe(before);
  });

  it.each([
    ["a source file changes", () => write("src/lib/search.ts", "better search")],
    ["a source file is added", () => write("src/lib/added.ts", "")],
    ["a source file is renamed", () => fs.renameSync(path.join(root, "src/lib/search.ts"), path.join(root, "src/lib/find.ts"))],
    ["a dependency changes", () => write("package-lock.json", '{"lockfileVersion":3}')],
    ["the build settings change", () => write("next.config.ts", "other config")],
  ])("changes when %s", (_, change) => {
    const before = codeBuildId(root, "");
    change();

    expect(codeBuildId(root, "")).not.toBe(before);
  });

  it("never contains \"ad\", which ad blockers look for in addresses: the ID names a folder of scripts", () => {
    const ids = Array.from({ length: 200 }, (_, version) => codeBuildId(root, `/v${version}`));

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => id.includes("ad"))).toEqual([]);
  });

  it("changes with the folder the site is served from, which is written into its scripts", () => {
    expect(codeBuildId(root, "/clearsweep")).not.toBe(codeBuildId(root, ""));
  });
});
