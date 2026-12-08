/**
 * `postbuild`: fixes Next.js segment prefetch files exported as folders on Windows.
 * See src/lib/build/flatten-segments.ts.
 */
import path from "node:path";
import { flattenSegmentDirs } from "../src/lib/build/flatten-segments";

const moved = flattenSegmentDirs(path.resolve(process.cwd(), "out"));
if (moved > 0) process.stdout.write(`Flattened ${moved} segment prefetch file(s) in out/\n`);
