import { z } from "zod";
import {
  BODY_TEXT_MAX,
  BRIEF_MAX,
  MAX_MODEL_YEAR,
  MIN_MODEL_YEAR,
  REFERENCE_MAX,
  SCHEMA_VERSION,
  SHORT_TEXT_MAX,
} from "./limits";

export { BODY_TEXT_MAX, MAX_MODEL_YEAR, MIN_MODEL_YEAR, SCHEMA_VERSION, SHORT_TEXT_MAX, URL_MAX } from "./limits";

export const SchemaVersionSchema = z.literal(SCHEMA_VERSION);

export const SlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be a lowercase kebab-case slug");

/** YYYY-MM-DD and a real calendar date. */
export const IsoDateSchema = z.iso.date("must be a real calendar date in YYYY-MM-DD form");

export const ModelYearSchema = z.int().min(MIN_MODEL_YEAR).max(MAX_MODEL_YEAR);

export const ShortTextSchema = z.string().trim().min(1).max(SHORT_TEXT_MAX);

/** Where in a document a citation points: section titles and pages. */
export const ReferenceTextSchema = z.string().trim().min(1).max(REFERENCE_MAX);

/** One line of plain text, shown under the card's name. */
export const BriefSchema = z.string().trim().min(1).max(BRIEF_MAX).regex(/^[^\r\n]*$/, "must be a single line");

export const BodyTextSchema = z.string().trim().min(1).max(BODY_TEXT_MAX);

/** Opaque field-note id: encodes nothing about the note's origin. */
export const NoteIdSchema = z.string().regex(/^FN-[0-9A-Z]{6}$/, "must be an opaque id like FN-A1B2C3");
