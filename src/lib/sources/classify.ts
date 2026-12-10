/**
 * `npm run check:sources`, step 2: sorts one fetch result into a status. Pure: no network.
 *
 * - OK: 2xx, and the response is the kind of document cited (a PDF for a `.pdf` URL).
 * - REDIRECTED: as OK, but the final URL differs from the cited one (fragments aside).
 * - BLOCKED: 401, 403 or 429. Some OEM sites refuse scripted requests: check by hand.
 * - STUB: 2xx for a `.pdf` URL whose response is not a PDF, usually an HTML page that redirects
 *   with JavaScript. Fails the check.
 * - BROKEN: any other status, a network, DNS or TLS error, or a page URL serving something that
 *   is not a document. Fails the check.
 */

/** Table order in the report: the passing statuses, then the two that fail the check. */
export const SOURCE_STATUSES = ["OK", "REDIRECTED", "BLOCKED", "STUB", "BROKEN"] as const;
export type SourceStatus = (typeof SOURCE_STATUSES)[number];

/** What one request returned. `bodyPrefix` is the start of the body (GET only), read as Latin-1. */
export interface HttpOutcome {
  readonly kind: "response";
  readonly status: number;
  readonly finalUrl: string;
  readonly contentType: string | null;
  readonly bodyPrefix: string | null;
}

export interface ErrorOutcome {
  readonly kind: "error";
  readonly reason: string;
  /** The request ran out of time (as opposed to a DNS, TLS or socket error). */
  readonly timedOut?: boolean;
}

export type FetchOutcome = HttpOutcome | ErrorOutcome;

export interface Classification {
  readonly status: SourceStatus;
  readonly detail: string;
}

type DocumentKind = "pdf" | "html" | "text" | "other";

const BLOCKED_STATUSES: ReadonlySet<number> = new Set([401, 403, 429]);
const FAILING_STATUSES: ReadonlySet<SourceStatus> = new Set(["BROKEN", "STUB"]);
const SERVER_ERROR_MIN = 500;
/** Readers accept the PDF header anywhere in the first 1024 bytes. */
const PDF_MARKER = "%PDF-";
/**
 * The usual first tag of an HTML document, after optional whitespace or a UTF-8 byte order mark
 * (EF BB BF, which the Latin-1 decoding turns into "ï»¿").
 */
const HTML_START = /^(?:\u00ef\u00bb\u00bf)?\s*<(?:!--|!doctype\s+html\b|html\b|head\b|body\b|script\b|meta\b|title\b)/i;
const MIME_KINDS: Readonly<Record<string, DocumentKind>> = {
  "application/pdf": "pdf",
  "text/html": "html",
  "application/xhtml+xml": "html",
  "text/plain": "text",
};
const KIND_LABELS: Readonly<Record<Exclude<DocumentKind, "other">, string>> = {
  pdf: "PDF document",
  html: "HTML page",
  text: "plain text",
};

/** True when the cited URL's path ends in `.pdf`, ignoring case, query and fragment. */
export function expectsPdf(url: string): boolean {
  try {
    return new URL(url).pathname.toLowerCase().endsWith(".pdf");
  } catch {
    return false;
  }
}

/** The media type without parameters, lower case: "Text/HTML; charset=utf-8" → "text/html". */
function mimeEssence(contentType: string | null): string | null {
  const essence = contentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  return essence === "" ? null : essence;
}

function kindFromBody(bodyPrefix: string | null): DocumentKind | null {
  if (bodyPrefix === null) return null;
  if (HTML_START.test(bodyPrefix)) return "html";
  return bodyPrefix.includes(PDF_MARKER) ? "pdf" : null;
}

/** What the response is. The body, when read, wins over the header: servers mislabel files. */
function describeDocument(outcome: HttpOutcome): { readonly kind: DocumentKind; readonly label: string } {
  const mime = mimeEssence(outcome.contentType);
  const fromMime = mime === null ? null : (MIME_KINDS[mime] ?? "other");
  const kind = kindFromBody(outcome.bodyPrefix) ?? fromMime ?? "other";
  if (mime !== null && fromMime === kind) return { kind, label: mime };
  return { kind, label: kind === "other" ? (mime ?? "no content type") : KIND_LABELS[kind] };
}

function withoutFragment(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.href;
  } catch {
    return url;
  }
}

function classifyDocument(citedUrl: string, outcome: HttpOutcome): Classification {
  const { kind, label } = describeDocument(outcome);
  if (expectsPdf(citedUrl) && kind !== "pdf") {
    return { status: "STUB", detail: `${kind === "other" ? label : KIND_LABELS[kind]} instead of a PDF` };
  }
  if (kind === "other") {
    return { status: "BROKEN", detail: `unexpected content type ${mimeEssence(outcome.contentType) ?? "(none)"}` };
  }
  if (withoutFragment(outcome.finalUrl) !== withoutFragment(citedUrl)) {
    return { status: "REDIRECTED", detail: `now ${outcome.finalUrl}` };
  }
  return { status: "OK", detail: label };
}

/** Sorts one fetch result for the cited URL into a status, with a short detail for the report. */
export function classifyOutcome(citedUrl: string, outcome: FetchOutcome): Classification {
  if (outcome.kind === "error") return { status: "BROKEN", detail: outcome.reason };
  const { status } = outcome;
  if (BLOCKED_STATUSES.has(status)) return { status: "BLOCKED", detail: `HTTP ${status}` };
  if (status < 200 || status > 299) return { status: "BROKEN", detail: `HTTP ${status}` };
  return classifyDocument(citedUrl, outcome);
}

/** OK and REDIRECTED settle a URL. Anything else gets a second opinion from a GET. */
export function isConclusive(classification: Classification): boolean {
  return classification.status === "OK" || classification.status === "REDIRECTED";
}

/** Network errors and 5xx may pass: worth one retry before calling a URL broken. */
export function isTransient(outcome: FetchOutcome): boolean {
  return outcome.kind === "error" || outcome.status >= SERVER_ERROR_MIN;
}

/** BROKEN and STUB fail the check; REDIRECTED and BLOCKED need a person to look. */
export function isFailing(status: SourceStatus): boolean {
  return FAILING_STATUSES.has(status);
}
