import path from "node:path";
import { describe, expect, it } from "vitest";
import { BODY_TYPES } from "@/schemas/enums";
import { clientEntries, readImports, walkClientGraph } from "../support/client-graph";

/**
 * Keeps heavy or unsafe packages out of the JavaScript every page loads (docs/PRD.md §10:
 * first-load JS ≤ ~150 KB gzipped). Zod stays on the build side: it is about 30 KB gzipped, and
 * building an object schema in the browser runs its `new Function` probe, which the CSP blocks.
 * MiniSearch loads only when someone uses the home page search.
 */
const graph = walkClientGraph(clientEntries());
const chainTo = (name: string) => graph.packages.get(name)?.join(" → ");

describe("client import graph", () => {
  it("finds the client components", () => {
    const files = [...graph.files.keys()].map((file) => path.relative(process.cwd(), file).split(path.sep).join("/"));
    expect(files).toEqual(expect.arrayContaining(["src/components/SpotExplorer.tsx", "src/components/Omnibox.tsx", "src/schemas/enums.ts"]));
  });

  it("never reaches Zod", () => {
    expect(chainTo("zod")).toBeUndefined();
  });

  it("never loads MiniSearch up front", () => {
    expect(chainTo("minisearch")).toBeUndefined();
  });

  it("never reaches the dev-only tools", () => {
    const devOnly = [...graph.files.keys()].filter((file) => /[\\/]lib[\\/](recalls|sources|research)[\\/]/.test(file));
    expect(devOnly).toEqual([]);
  });

  it("never reaches server-only modules", () => {
    expect(chainTo("server-only")).toBeUndefined();
  });

  it("keeps the guides out of what every page loads: a vehicle page fetches one body type's file with the overlay", () => {
    const baselines = (file: string) =>
      [...walkClientGraph([path.join(process.cwd(), "src", file)]).files.keys()].flatMap((found) => /content[\\/]baselines[\\/](\w+)\.json$/.exec(found)?.[1] ?? []).sort();

    expect(baselines("components/SpotExplorer.tsx")).toEqual([]);
    expect(baselines("components/GuideSheet.tsx")).toEqual([]);
    for (const bodyType of BODY_TYPES) expect(baselines(`lib/guides/${bodyType}.ts`)).toEqual([bodyType, "ev_hybrid"].sort());
  });
});

describe("readImports", () => {
  it("keeps value imports, side-effect imports and re-exports", () => {
    const text = 'import a from "a";\nimport { b, type B } from "b";\nimport "c";\nexport { d } from "d";\nexport * from "e";';
    expect(readImports("x.ts", text).staticSpecifiers).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("drops type-only imports and exports, which compile away", () => {
    const text = 'import type { A } from "a";\nimport { type B } from "b";\nexport type { C } from "c";\nexport { type D } from "d";';
    expect(readImports("x.ts", text).staticSpecifiers).toEqual([]);
  });

  it("lists dynamic imports apart: they become lazy chunks", () => {
    const text = 'export async function load() {\n  return import("minisearch");\n}';
    expect(readImports("x.ts", text)).toEqual({ staticSpecifiers: [], dynamicSpecifiers: ["minisearch"] });
  });
});
