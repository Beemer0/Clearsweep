/**
 * Content limits, with no Zod so client code can use them (search parses model years in the
 * browser). ./primitives builds the Zod schemas from these and re-exports them.
 */
export const SCHEMA_VERSION = 3;
export const MIN_MODEL_YEAR = 1980;
export const MAX_MODEL_YEAR = 2100;
export const SHORT_TEXT_MAX = 120;
/** A citation's reference: room for every section and page of a document cited once (V12). */
export const REFERENCE_MAX = 240;
/** A pin's label: the name beside the drawing, at most three short lines on a phone. */
export const PIN_LABEL_MAX = 28;
/** A card's one line: how the spot opens, or where it is. */
export const BRIEF_MAX = 90;
export const BODY_TEXT_MAX = 600;
export const URL_MAX = 2048;
