import { z } from "zod";

export const SCHEMA_VERSION = 1;
export const MIN_MODEL_YEAR = 1980;
export const MAX_MODEL_YEAR = 2100;
export const SHORT_TEXT_MAX = 120;
export const BODY_TEXT_MAX = 600;
export const URL_MAX = 2048;

export const SchemaVersionSchema = z.literal(SCHEMA_VERSION);

export const SlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be a lowercase kebab-case slug");

/** YYYY-MM-DD and a real calendar date. */
export const IsoDateSchema = z.iso.date("must be a real calendar date in YYYY-MM-DD form");

export const ModelYearSchema = z.int().min(MIN_MODEL_YEAR).max(MAX_MODEL_YEAR);

export const ShortTextSchema = z.string().trim().min(1).max(SHORT_TEXT_MAX);

export const BodyTextSchema = z.string().trim().min(1).max(BODY_TEXT_MAX);

/** Opaque field-note id: encodes nothing about the note's origin. */
export const NoteIdSchema = z.string().regex(/^FN-[0-9A-Z]{6}$/, "must be an opaque id like FN-A1B2C3");
