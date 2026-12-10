import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

/**
 * The static import graph of the browser code: every module under src/ that starts with
 * "use client", followed through the value imports the bundler keeps. Type-only imports are
 * erased at compile time and dynamic import() becomes a lazy chunk, so neither is followed.
 */

const SRC = path.join(process.cwd(), "src");
const SOURCE_EXTENSIONS = [".ts", ".tsx"];

export interface ModuleImports {
  /** Value imports the bundler keeps in the same chunk graph. */
  readonly staticSpecifiers: readonly string[];
  /** import("…") calls: split into chunks loaded on demand. */
  readonly dynamicSpecifiers: readonly string[];
}

/** Where a package or file was first reached from, as a chain of src-relative paths. */
export interface ClientGraph {
  readonly files: ReadonlyMap<string, readonly string[]>;
  readonly packages: ReadonlyMap<string, readonly string[]>;
}

function isTypeOnlyImport(node: ts.ImportDeclaration): boolean {
  const clause = node.importClause;
  if (clause === undefined) return false; // import "x": a side effect, always kept
  if (clause.isTypeOnly) return true;
  if (clause.name !== undefined) return false;
  const bindings = clause.namedBindings;
  return bindings !== undefined && ts.isNamedImports(bindings) && bindings.elements.length > 0 && bindings.elements.every((item) => item.isTypeOnly);
}

function isTypeOnlyExport(node: ts.ExportDeclaration): boolean {
  if (node.isTypeOnly) return true;
  const clause = node.exportClause;
  return clause !== undefined && ts.isNamedExports(clause) && clause.elements.length > 0 && clause.elements.every((item) => item.isTypeOnly);
}

function specifierText(node: ts.Expression | undefined): string | null {
  return node !== undefined && ts.isStringLiteral(node) ? node.text : null;
}

export function readImports(fileName: string, text: string): ModuleImports {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const staticSpecifiers: string[] = [];
  const dynamicSpecifiers: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && !isTypeOnlyImport(node)) {
      const spec = specifierText(node.moduleSpecifier);
      if (spec !== null) staticSpecifiers.push(spec);
    } else if (ts.isExportDeclaration(node) && !isTypeOnlyExport(node)) {
      const spec = specifierText(node.moduleSpecifier);
      if (spec !== null) staticSpecifiers.push(spec);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const spec = specifierText(node.arguments[0]);
      if (spec !== null) dynamicSpecifiers.push(spec);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { staticSpecifiers, dynamicSpecifiers };
}

/** "zod" for "zod/v4", "@scope/pkg" for "@scope/pkg/sub". */
function packageName(specifier: string): string {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : (parts[0] ?? specifier);
}

/** The file a local specifier points to, or null for a package. Throws for a local file that does not exist. */
export function resolveLocal(specifier: string, fromFile: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = path.join(SRC, specifier.slice(2));
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(fromFile), specifier);
  else return null;
  const candidates = [base, ...SOURCE_EXTENSIONS.map((ext) => base + ext), ...SOURCE_EXTENSIONS.map((ext) => path.join(base, `index${ext}`))];
  const found = candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
  if (found === undefined) throw new Error(`cannot resolve "${specifier}" from ${fromFile}`);
  return found;
}

const relative = (file: string) => path.relative(process.cwd(), file).split(path.sep).join("/");

/** Every client module, followed through its static value imports. */
export function walkClientGraph(entries: readonly string[]): ClientGraph {
  const files = new Map<string, readonly string[]>();
  const packages = new Map<string, readonly string[]>();
  const queue: Array<{ file: string; chain: readonly string[] }> = entries.map((file) => ({ file, chain: [relative(file)] }));
  while (queue.length > 0) {
    const next = queue.shift();
    if (next === undefined || files.has(next.file)) continue;
    files.set(next.file, next.chain);
    if (!SOURCE_EXTENSIONS.includes(path.extname(next.file))) continue; // JSON and CSS have no imports
    const { staticSpecifiers } = readImports(next.file, fs.readFileSync(next.file, "utf8"));
    for (const specifier of staticSpecifiers) {
      const target = resolveLocal(specifier, next.file);
      if (target === null) {
        const name = packageName(specifier);
        if (!packages.has(name)) packages.set(name, [...next.chain, name]);
      } else {
        queue.push({ file: target, chain: [...next.chain, relative(target)] });
      }
    }
  }
  return { files, packages };
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return SOURCE_EXTENSIONS.includes(path.extname(entry.name)) && !entry.name.includes(".test.") ? [full] : [];
  });
}

const USE_CLIENT = /^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*["']use client["']/;

/** Modules under src/ that start with the "use client" directive. */
export function clientEntries(): string[] {
  return sourceFiles(SRC).filter((file) => USE_CLIENT.test(fs.readFileSync(file, "utf8")));
}
