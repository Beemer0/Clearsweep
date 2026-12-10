import { describe, expect, it } from "vitest";
import {
  classifyOutcome,
  expectsPdf,
  isConclusive,
  isFailing,
  isTransient,
  type FetchOutcome,
  type HttpOutcome,
} from "@/lib/sources/classify";

const PDF = "https://example.com/docs/example-manual.pdf";
const PAGE = "https://example.com/press/example-release";

function http(overrides: Partial<HttpOutcome> = {}): HttpOutcome {
  return { kind: "response", status: 200, finalUrl: PDF, contentType: "application/pdf", bodyPrefix: null, ...overrides };
}

const page = (overrides: Partial<HttpOutcome> = {}) => http({ finalUrl: PAGE, contentType: "text/html", ...overrides });

describe("expectsPdf", () => {
  it("is true when the path ends in .pdf, in any case, with or without a query or fragment", () => {
    expect(expectsPdf(PDF)).toBe(true);
    expect(expectsPdf("https://example.com/DOCS/MANUAL.PDF")).toBe(true);
    expect(expectsPdf("https://example.com/docs/manual.pdf?sisuffix=ff&locale=en")).toBe(true);
    expect(expectsPdf("https://example.com/docs/manual.pdf#page=12")).toBe(true);
  });

  it("is false for other paths, a .pdf only in the query, and values that are not URLs", () => {
    expect(expectsPdf(PAGE)).toBe(false);
    expect(expectsPdf("https://example.com/docs/manual.pdf/view")).toBe(false);
    expect(expectsPdf("https://example.com/download?file=manual.pdf")).toBe(false);
    expect(expectsPdf("manual.pdf")).toBe(false);
  });
});

describe("classifyOutcome: OK", () => {
  it("accepts a .pdf URL served as application/pdf, whatever the parameters or case", () => {
    expect(classifyOutcome(PDF, http())).toEqual({ status: "OK", detail: "application/pdf" });
    expect(classifyOutcome(PDF, http({ contentType: "Application/PDF; qs=0.001" })).status).toBe("OK");
  });

  it("accepts a .pdf URL whose body starts like a PDF, even under a generic content type", () => {
    const outcome = http({ contentType: "application/octet-stream", bodyPrefix: "%PDF-1.7\n%âã" });
    expect(classifyOutcome(PDF, outcome)).toEqual({ status: "OK", detail: "PDF document" });
  });

  it("accepts a web page served as HTML, XHTML or plain text, and a PDF served from a URL without .pdf", () => {
    expect(classifyOutcome(PAGE, page())).toEqual({ status: "OK", detail: "text/html" });
    expect(classifyOutcome(PAGE, page({ contentType: "text/html; charset=UTF-8" })).status).toBe("OK");
    expect(classifyOutcome(PAGE, page({ contentType: "application/xhtml+xml" })).status).toBe("OK");
    expect(classifyOutcome(PAGE, page({ contentType: "text/plain" })).status).toBe("OK");
    expect(classifyOutcome(PAGE, page({ contentType: "application/pdf" })).status).toBe("OK");
  });

  it("accepts a page with no content type when the body shows HTML", () => {
    const outcome = page({ contentType: null, bodyPrefix: "\n  <!DOCTYPE html><html lang=en>" });
    expect(classifyOutcome(PAGE, outcome)).toEqual({ status: "OK", detail: "HTML page" });
  });

  it("does not count a dropped fragment as a redirect", () => {
    const cited = "https://example.com/first-responders#example-model";
    expect(classifyOutcome(cited, page({ finalUrl: "https://example.com/first-responders" })).status).toBe("OK");
  });
});

describe("classifyOutcome: STUB", () => {
  it("flags HTML served for a .pdf URL: a JavaScript redirect page, not the document", () => {
    expect(classifyOutcome(PDF, http({ contentType: "text/html; charset=utf-8" }))).toEqual({
      status: "STUB",
      detail: "HTML page instead of a PDF",
    });
  });

  it("trusts the body over the header: an HTML body under a PDF content type is a stub", () => {
    const outcome = http({ bodyPrefix: "<html><head><script>location.replace('/x')</script>" });
    expect(classifyOutcome(PDF, outcome).status).toBe("STUB");
  });

  it("sees an HTML body behind a UTF-8 byte order mark, which arrives as three Latin-1 characters", () => {
    const outcome = http({ bodyPrefix: "\u00ef\u00bb\u00bf\n<!DOCTYPE html><html>" });
    expect(classifyOutcome(PDF, outcome).status).toBe("STUB");
  });

  it("flags anything else that is not a PDF for a .pdf URL", () => {
    expect(classifyOutcome(PDF, http({ contentType: "application/json", bodyPrefix: '{"error":"gone"}' }))).toEqual({
      status: "STUB",
      detail: "application/json instead of a PDF",
    });
    expect(classifyOutcome(PDF, http({ contentType: null }))).toEqual({
      status: "STUB",
      detail: "no content type instead of a PDF",
    });
  });

  it("wins over REDIRECTED when a .pdf URL now lands on an HTML page", () => {
    const outcome = http({ finalUrl: "https://example.com/login", contentType: "text/html" });
    expect(classifyOutcome(PDF, outcome).status).toBe("STUB");
  });
});

describe("classifyOutcome: REDIRECTED", () => {
  it("reports a different final URL that still serves the right kind of document", () => {
    const moved = "https://example.com/archive/example-manual.pdf";
    expect(classifyOutcome(PDF, http({ finalUrl: moved }))).toEqual({ status: "REDIRECTED", detail: `now ${moved}` });
  });

  it("treats a changed scheme, path or query as a redirect", () => {
    expect(classifyOutcome(PAGE, page({ finalUrl: `${PAGE}/` })).status).toBe("REDIRECTED");
    expect(classifyOutcome(PAGE, page({ finalUrl: `${PAGE}?lang=en` })).status).toBe("REDIRECTED");
  });
});

describe("classifyOutcome: BLOCKED", () => {
  it.each([401, 403, 429])("marks HTTP %i as refused, for a manual check", (status) => {
    expect(classifyOutcome(PAGE, page({ status }))).toEqual({ status: "BLOCKED", detail: `HTTP ${status}` });
  });
});

describe("classifyOutcome: BROKEN", () => {
  it.each([400, 404, 410, 500, 503])("fails on HTTP %i", (status) => {
    expect(classifyOutcome(PDF, http({ status }))).toEqual({ status: "BROKEN", detail: `HTTP ${status}` });
  });

  it("fails on a redirect status that was not followed", () => {
    expect(classifyOutcome(PAGE, page({ status: 300 }))).toEqual({ status: "BROKEN", detail: "HTTP 300" });
  });

  it("fails on a network, DNS or TLS error, giving its reason", () => {
    const outcome: FetchOutcome = { kind: "error", reason: "ENOTFOUND" };
    expect(classifyOutcome(PDF, outcome)).toEqual({ status: "BROKEN", detail: "ENOTFOUND" });
  });

  it("fails when a web page URL serves something that is not a document", () => {
    expect(classifyOutcome(PAGE, page({ contentType: "image/png" }))).toEqual({
      status: "BROKEN",
      detail: "unexpected content type image/png",
    });
    expect(classifyOutcome(PAGE, page({ contentType: null }))).toEqual({
      status: "BROKEN",
      detail: "unexpected content type (none)",
    });
  });
});

describe("result helpers", () => {
  it("isConclusive: only OK and REDIRECTED settle a URL without a second request", () => {
    expect(isConclusive({ status: "OK", detail: "" })).toBe(true);
    expect(isConclusive({ status: "REDIRECTED", detail: "" })).toBe(true);
    expect(isConclusive({ status: "BLOCKED", detail: "" })).toBe(false);
    expect(isConclusive({ status: "STUB", detail: "" })).toBe(false);
    expect(isConclusive({ status: "BROKEN", detail: "" })).toBe(false);
  });

  it("isTransient: network errors and 5xx are worth one retry; other statuses are not", () => {
    expect(isTransient({ kind: "error", reason: "ECONNRESET" })).toBe(true);
    expect(isTransient(http({ status: 502 }))).toBe(true);
    expect(isTransient(http({ status: 404 }))).toBe(false);
    expect(isTransient(http({ status: 429 }))).toBe(false);
    expect(isTransient(http())).toBe(false);
  });

  it("isFailing: only BROKEN and STUB fail the check", () => {
    expect(isFailing("BROKEN")).toBe(true);
    expect(isFailing("STUB")).toBe(true);
    expect(isFailing("OK")).toBe(false);
    expect(isFailing("REDIRECTED")).toBe(false);
    expect(isFailing("BLOCKED")).toBe(false);
  });
});
