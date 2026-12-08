import path from "node:path";
import { describe, expect, it } from "vitest";
import { readContentFiles } from "@/lib/content/read";
import { validateContent } from "@/lib/content/validate";

/** The merge gate: the committed content/ tree must pass every rule in docs/SCHEMA.md §10. */
describe("committed content", () => {
  it("passes validation with no errors", () => {
    const { files, errors, warnings } = readContentFiles(path.join(process.cwd(), "content"));

    const result = validateContent(files, errors, warnings);

    expect(result.errors).toEqual([]);
  });
});
