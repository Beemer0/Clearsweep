/**
 * `npm run validate:content`: validates content/ against docs/SCHEMA.md §10.
 * Exits non-zero on any error so CI and `npm run build` stop.
 */
import path from "node:path";
import { runContentValidation } from "../src/lib/content/cli";

const root = path.resolve(process.cwd(), "content");
process.exitCode = runContentValidation(root, (line) => process.stdout.write(`${line}\n`));
