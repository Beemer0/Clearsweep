import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  QUOTE_MAX_WORDS,
  checkQuotes,
  createTextReader,
  findQuote,
  formatQuoteCheck,
  htmlToText,
  normalizeForMatch,
  pageMarks,
  parseQuotesFile,
  splitPages,
  summarizeQuoteChecks,
  type QuoteEntry,
} from "@/lib/research/quotes";
import { omit } from "../support/factories";

// Placeholder manual text only: no real vehicle facts.
const MANUAL_TXT = [
  "Storage                                   312\nThe underfloor bin is under the cargo\n      floor panel. Lift the panel to reach it.\n312",
  "Seats                                     313\nFold the example seat for the stor-\n   age tray.\n313",
].join("\f").concat("\f");
const MANUAL_PATH = "manual.txt";
const WEB_PATH = "web-manual.html";
const WEB_HTML = "<html><script>var x = 'Lift';</script><p>Open the bin&nbsp;lid &amp; look inside.</p></html>";

function entry(overrides: Partial<QuoteEntry> = {}): QuoteEntry {
  return {
    doc: "2019 Example Model Owner's Manual",
    url: "https://example.com/manuals/example-model.pdf",
    localText: MANUAL_PATH,
    pdfPage: 1,
    printedPage: "312",
    section: "Storage",
    quote: "The underfloor bin is under the cargo floor panel.",
    flags: [],
    ...overrides,
  };
}

const files: Readonly<Record<string, string>> = { [MANUAL_PATH]: MANUAL_TXT, [WEB_PATH]: WEB_HTML };
function readFixture(file: string): string {
  const text = files[file];
  if (text === undefined) throw new Error(`cannot read ${file}`);
  return text;
}

describe("splitPages", () => {
  it("splits pdftotext output on form feeds and drops the empty piece after the last one", () => {
    expect(splitPages("one\ftwo\f")).toEqual(["one", "two"]);
  });

  it("keeps a last page that has no trailing form feed", () => {
    expect(splitPages("one\ftwo")).toEqual(["one", "two"]);
  });

  it("keeps blank pages in place, so page numbers stay aligned", () => {
    expect(splitPages("one\f\fthree\f")).toEqual(["one", "", "three"]);
  });
});

describe("normalizeForMatch", () => {
  it.each([
    ["curly quotes", "the “bin” isn’t", 'the "bin" isn\'t'],
    ["ligatures", "ﬁller", "filler"],
    ["soft hyphens", "stor­age", "storage"],
    ["a hyphen at a line break", "cargo-\n   floor", "cargo-floor"],
    ["a Windows line break after a hyphen", "cargo-\r\nfloor", "cargo-floor"],
    ["en dashes, em dashes and a typed double hyphen", "Bins — Box – Tray -- Hook", "bins - box - tray - hook"],
    ["a dash at the end of a line, which does not join words", "Bins —\n  Box", "bins - box"],
    ["runs of spaces, tabs and non-breaking spaces", "  Lift\t the \n PANEL ", "lift the panel"],
  ])("evens out %s", (_label, input, expected) => {
    expect(normalizeForMatch(input)).toBe(expected);
  });
});

describe("findQuote", () => {
  const page = "The underfloor bin is under the cargo\n      floor panel.\nUse the stor-\n  age tray (if equipped).";

  it("matches a quote that pdftotext wrapped across indented lines", () => {
    expect(findQuote(page, "the underfloor bin is under the cargo floor panel.")).toBe("exact");
  });

  it("matches a word hyphenated across a line only loosely", () => {
    expect(findQuote(page, "Use the storage tray (if equipped).")).toBe("loose");
  });

  it("matches a quote copied with a space after a line-break hyphen only loosely", () => {
    expect(findQuote(page, "Use the stor- age tray")).toBe("loose");
  });

  it("does not ignore changed punctuation, even loosely", () => {
    expect(findQuote(page, "Use the storage tray, if equipped")).toBeNull();
  });

  it.each([
    ["a moved decimal point", "Torque 2.5 units", "Torque 25 units"],
    ["a dropped thousands separator", "Holds 1,000 items", "Holds 1000 items"],
    ["a range read as one number", "Fits 10-20 items", "Fits 1020 items"],
    ["a range split across a line", "Fits 1020 items", "Fits 10-\n20 items"],
  ])("never lets %s pass as a loose match", (_label, quote, text) => {
    expect(findQuote(text, quote)).toBeNull();
  });

  it("returns null when the quote is not there", () => {
    expect(findQuote(page, "The spare tire is under the floor.")).toBeNull();
  });

  it("never matches a quote with no letters or digits", () => {
    expect(findQuote(page, " ... ")).toBeNull();
  });
});

describe("htmlToText", () => {
  it("drops scripts, styles, comments and tags", () => {
    const html = "<style>p{}</style><!-- Lift --><p>Open <b>the</b> bin.</p><script>Lift()</script>";

    expect(htmlToText(html).replace(/\s+/g, " ").trim()).toBe("Open the bin.");
  });

  it("decodes named, decimal and hex entities", () => {
    expect(htmlToText("a&amp;b &lt;c&gt; it&rsquo;s it&#8217;s it&#x2019;s&nbsp;x")).toBe("a&b <c> it’s it’s it’s x");
  });

  it("leaves unknown and out-of-range entities as written", () => {
    expect(htmlToText("&bogus; &#x110000;")).toBe("&bogus; &#x110000;");
  });
});

describe("pageMarks", () => {
  it("gives the first and last non-blank lines, where printed page numbers sit", () => {
    expect(pageMarks("\n  Storage   312 \nbody\n 312  \n\n")).toEqual({ first: "Storage 312", last: "312" });
  });

  it("gives empty marks for a blank page", () => {
    expect(pageMarks(" \n ")).toEqual({ first: "", last: "" });
  });
});

describe("parseQuotesFile", () => {
  it("accepts a quotes array and defaults flags to none", () => {
    expect(parseQuotesFile(JSON.stringify([omit(entry(), "flags")]))).toEqual([entry()]);
  });

  it("rejects text that is not JSON", () => {
    expect(() => parseQuotesFile("[{")).toThrow(/not valid JSON/);
  });

  it.each([
    ["an http URL", { ...entry(), url: "http://example.com/manual.pdf" }, "[0].url"],
    ["a page number below 1", { ...entry(), pdfPage: 0 }, "[0].pdfPage"],
    ["an empty quote", { ...entry(), quote: "  " }, "[0].quote"],
    ["an unknown key", { ...entry(), page: 3 }, "[0]"],
  ])("rejects %s and names where", (_label, value, where) => {
    expect(() => parseQuotesFile(JSON.stringify([value]))).toThrow(where);
  });
});

describe("checkQuotes", () => {
  it("finds a quote on its PDF page", () => {
    const [result] = checkQuotes([entry()], readFixture);

    expect(result?.status).toBe("exact");
  });

  it("reports a quote that is on another page as missing, with the page's marks", () => {
    const [result] = checkQuotes([entry({ pdfPage: 2 })], readFixture);

    expect(result?.status).toBe("missing");
    expect(result?.detail).toContain('page starts "Seats');
    expect(result?.detail).toContain('ends "313"');
  });

  it("reports a page past the end of the text as an error", () => {
    const [result] = checkQuotes([entry({ pdfPage: 3 })], readFixture);

    expect(result?.status).toBe("error");
    expect(result?.detail).toContain("has 2 pages");
  });

  it("checks the whole text when the quote has no PDF page (HTML manuals)", () => {
    const [result] = checkQuotes([entry({ localText: WEB_PATH, pdfPage: null, quote: "Open the bin lid & look inside." })], readFixture);

    expect(result?.status).toBe("exact");
  });

  it("does not match text that only appears inside an HTML script", () => {
    const [result] = checkQuotes([entry({ localText: WEB_PATH, pdfPage: null, quote: "var x" })], readFixture);

    expect(result?.status).toBe("missing");
  });

  it("leaves a quote with no local text unchecked", () => {
    const [result] = checkQuotes([entry({ localText: null })], readFixture);

    expect(result?.status).toBe("unchecked");
  });

  it("reports an unreadable text file as an error", () => {
    const [result] = checkQuotes([entry({ localText: "missing.txt" })], readFixture);

    expect(result?.status).toBe("error");
    expect(result?.detail).toContain("cannot read missing.txt");
  });

  it(`warns about a quote longer than ${QUOTE_MAX_WORDS} words`, () => {
    const long = Array.from({ length: QUOTE_MAX_WORDS + 1 }, () => "word").join(" ");

    const [result] = checkQuotes([entry({ localText: null, quote: long })], readFixture);

    expect(result?.warnings).toEqual([`quote is ${QUOTE_MAX_WORDS + 1} words; keep quotes under ${QUOTE_MAX_WORDS}`]);
  });

  it("reads each text file once", () => {
    let reads = 0;
    const counting = (file: string) => {
      reads += 1;
      return readFixture(file);
    };

    checkQuotes([entry(), entry({ pdfPage: 2 }), entry()], counting);

    expect(reads).toBe(1);
  });
});

describe("formatQuoteCheck and summarizeQuoteChecks", () => {
  const results = checkQuotes(
    [
      entry(),
      entry({ quote: "Fold the example seat for the storage tray.", pdfPage: 2 }),
      entry({ pdfPage: 2 }),
      entry({ localText: null }),
      entry({ pdfPage: 9 }),
    ],
    readFixture,
  );
  const resultAt = (index: number) => {
    const result = results[index];
    if (result === undefined) throw new Error(`no result ${index}`);
    return result;
  };

  it("formats one line per quote with its status, document and page", () => {
    expect(formatQuoteCheck(resultAt(0))).toMatch(/^OK {4}#1 \[2019 Example Model Owner's Manual\] PDF p\.1 \(printed 312\): "The underfloor bin/);
    expect(formatQuoteCheck(resultAt(1))).toMatch(/^LOOSE {1}#2 /);
    expect(formatQuoteCheck(resultAt(2))).toMatch(/^MISS {2}#3 .*\n {6}page starts/);
  });

  it("counts each status and fails when any quote is missing or unreadable", () => {
    expect(summarizeQuoteChecks(results)).toEqual({
      counts: { exact: 1, loose: 1, missing: 1, unchecked: 1, error: 1 },
      line: "5 quote(s): 1 exact, 1 loose, 1 missing, 1 unchecked (no local text), 1 error(s)",
      failed: true,
    });
  });

  it("passes when every checked quote is found", () => {
    expect(summarizeQuoteChecks(results.slice(0, 2)).failed).toBe(false);
  });
});

describe("createTextReader", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("resolves relative paths against the quotes file's folder and keeps absolute ones", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "clearsweep-quotes-"));
    dirs.push(dir);
    fs.writeFileSync(path.join(dir, "manual.txt"), "relative");
    const absolute = path.join(dir, "other.txt");
    fs.writeFileSync(absolute, "absolute");

    const read = createTextReader(dir);

    expect(read("manual.txt")).toBe("relative");
    expect(read(absolute)).toBe("absolute");
  });
});
