import { z } from "zod";
import { SourceTypeSchema } from "./enum-schemas";
import { addRuleIssue, type RefineCtx } from "./issues";
import { IsoDateSchema, NoteIdSchema, ReferenceTextSchema, ShortTextSchema, URL_MAX } from "./primitives";

const SourceObject = z.strictObject({
  type: SourceTypeSchema,
  title: ShortTextSchema,
  publisher: ShortTextSchema.optional(),
  reference: ReferenceTextSchema.optional(),
  url: z.string().max(URL_MAX).optional(),
  noteId: NoteIdSchema.optional(),
  accessedDate: IsoDateSchema,
});
type SourceFields = z.infer<typeof SourceObject>;

/** Literal "https://", a host, no embedded credentials, no surrounding whitespace. */
export function isHttpsUrl(value: string): boolean {
  if (value !== value.trim() || !value.startsWith("https://")) return false;
  try {
    const url = new URL(value);
    return url.hostname !== "" && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

/** V5: citation completeness per source type, https-only URLs. */
function checkCitation(source: SourceFields, ctx: RefineCtx): void {
  if (source.url !== undefined && !isHttpsUrl(source.url)) {
    addRuleIssue(ctx, "V5", "url must be an https:// URL with a host, no credentials and no surrounding spaces", [
      "url",
    ]);
  }
  if (source.type === "field_note") {
    if (source.noteId === undefined) addRuleIssue(ctx, "V5", "field_note sources need a noteId", ["noteId"]);
    if (source.url !== undefined) addRuleIssue(ctx, "V5", "field_note sources must not have a url", ["url"]);
    return;
  }
  if (source.url === undefined && source.reference === undefined) {
    addRuleIssue(ctx, "V5", `${source.type} sources need a url or a reference`);
  }
  if (source.noteId !== undefined) {
    addRuleIssue(ctx, "V5", "only field_note sources may have a noteId", ["noteId"]);
  }
}

export const SourceSchema = SourceObject.superRefine(checkCitation);
export type Source = z.infer<typeof SourceSchema>;

/**
 * The document a URL points to, for spotting a document cited twice (V12): the parsed URL
 * (so the host's case does not matter) without its #fragment, which only picks a spot inside
 * the same document. Unparseable values (already a V5 error) compare as written.
 */
export function citedDocumentKey(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.href;
  } catch {
    return url;
  }
}
