# ClearSweep — Content research workflow

How `oem_documented` facts are researched and checked before they go into `content/`. It applies to people and agents alike, and sits under the data integrity protocol in [CLAUDE.md](../CLAUDE.md) and the citation rules in [PRD §11](PRD.md#11-content-operations).

In short: download the OEM document, extract its text, write down every fact as a verbatim quote with its page, check every quote against the page by script, then write the card in your own words and cite the pages.

The tools are dev-only. `scripts/fetch-source.ts` and `scripts/check-quotes.ts` (logic in `src/lib/research/`) run on your machine; the app never imports them, and they add no runtime request.

## 1. Research rules

1. **No facts from memory.** Every fact comes from a document you downloaded for this research, as a verbatim quote with its exact `https://` URL, section title and printed page (plus the PDF page for PDFs). For unpaginated HTML manuals, give the section title and the page URL.
2. **Expected items are claims to check, not facts.** If no document you fetched states it, write "not found". Never guess a URL, document or part number, publication code, page number, generation code or model year.
3. **Generation and platform codes, and platform sharing,** only when an OEM document you fetched uses them. Quote that sentence; otherwise "not found". The same goes for words like "fourth-generation".
4. **High voltage and airbags:** quote only where components are and the do-not-touch warnings. Never record disable, power-down, disconnect or removal steps, and never quote wait times: if a document gives one, write "gives a wait time; not quoted". Card copy says to follow the OEM emergency response guide, and if that is unknown, to treat the system as live.
5. **No fastener or Torx sizes,** except for a card's `fastenerNotes` on an `oem_documented` void, quoted from the OEM document.
6. **Mark the kind of evidence:** `"drawing label only"` for text that is only a label on an illustration, and `"inside procedure: <name>"` for a quote inside a procedure (jump-starting, battery or filter replacement, changing a tire).
7. **Short quotes:** under 40 words, only the sentences that state the fact. `check-quotes` warns about longer ones.
8. **Printed page vs PDF page.** The *PDF page* is the page's position in the file (the 1st, 2nd, … page); `check-quotes` uses it. The *printed page* is the number printed on the page; content cites it. Work out each manual's offset from its running heads and footers (see §4) and state it in your notes. Covers, tables of contents and blank pages usually make the two differ.
9. **Copy quotes character for character** from the extracted text, so the script can check them.
10. **Only cite URLs you fetched** (HTTP 200) or that the OEM lists. If you built a URL from a pattern, say so, and confirm it downloads the expected document.

## 2. Tools

- Node.js and `npm install` (the repo's own toolchain).
- `pdftotext` (from Poppler or Xpdf), an **optional external tool**: it is not a project dependency and is not vendored. Check with `pdftotext -v`. Git Bash on Windows may already have it (`which pdftotext`); on macOS, `brew install poppler`; on Debian or Ubuntu, `apt install poppler-utils`.

## 3. Download a document

```powershell
npm run fetch:source -- https://example.com/manuals/example-model-2019.pdf example-model-2019-om
```

- The file goes to `.sources/` (git-ignored), named from the second argument or the URL. Its extension comes from what was downloaded, never from the server or the URL: `.pdf` for a PDF signature, `.html` or `.txt` for HTML or plain text, and an inert `.bin` for anything else.
- A sidecar `<file>.source.json` records the URL, where redirects ended, the access date (use it for `accessedDate`), the content type, the size and the SHA-256.
- Downloads are https-only, capped at 200 MB, and never overwrite an earlier download: pick a new name or delete the old file first.
- **Downloads are untrusted data.** Never run, install or open anything from them with a program that executes code; read the extracted text instead. Never commit them: `.sources/` stays local, and that includes quotes files, which hold verbatim OEM text.
- If the download was redirected, cite the URL the OEM publishes, not a CDN address.
- For a copy on web.archive.org, cite the archive's viewer address, `https://web.archive.org/web/<timestamp>/<original URL>`. The raw `<timestamp>id_/` form of a web page can loop between snapshots, in browsers too, so use it only to download.
- HTML pages that build their text with JavaScript save without it. If the quote is not in the saved file, set `localText` to `null` for that quote (see §5) and say in the PR how you checked it.

## 4. Extract the text

```powershell
pdftotext -layout .sources/example-model-2019-om.pdf .sources/example-model-2019-om.txt
```

`pdftotext` ends every page with a form feed, so the n-th piece is PDF page n. To read one page with its first and last lines (running head, printed page number):

```powershell
npm run check:quotes -- --page .sources/example-model-2019-om.txt 312
```

To list the PDF pages that contain a phrase (Git Bash):

```sh
awk 'BEGIN { RS = "\f" } tolower($0) ~ /underfloor/ { print NR }' .sources/example-model-2019-om.txt
```

- `-layout` keeps columns side by side, which can split a quote that runs down one column. If such a quote does not match, extract again without `-layout` into another file and point that quote's `localText` at it.
- Text that is only in an image (a scanned cover, a labeled drawing) is not in the output. Read it from the rendered page, set `localText` to `null`, and add a flag such as `"image text: read from rendered page"`.

## 5. Record the quotes

Keep one quotes file per document set, for example `.sources/example-model-2019-quotes.json`: a JSON array with one entry per quote.

| Field | Value |
|---|---|
| `doc` | Short document name, as on its cover or listing |
| `url` | The `https://` URL you will cite |
| `localText` | The extracted text file: relative to the quotes file, or absolute. `null` when no text file holds the quote |
| `pdfPage` | PDF page (1 = first page of the file); `null` for HTML manuals, which are checked as a whole |
| `printedPage` | The page number as printed, or `null` |
| `section` | Section title as printed |
| `quote` | Verbatim text, copied from the extracted text |
| `flags` | `[]`, or `"drawing label only"`, `"inside procedure: <name>"`, `"image text: …"` |

```json
[
  {
    "doc": "2019 Example Model Owner's Manual",
    "url": "https://example.com/manuals/example-model-2019.pdf",
    "localText": "example-model-2019-om.txt",
    "pdfPage": 314,
    "printedPage": "312",
    "section": "Storage",
    "quote": "The underfloor bin is under the cargo floor panel.",
    "flags": []
  }
]
```

## 6. Check every quote

```powershell
npm run check:quotes -- .sources/example-model-2019-quotes.json
```

Each quote is matched against its PDF page, or against the whole text for an HTML manual (tags, scripts and styles removed). Matching ignores case, line wrapping, layout spacing, curly versus straight quotes, en and em dashes versus hyphens, ligatures and soft hyphens. Every other character must match.

| Status | Meaning |
|---|---|
| `OK` | Found on the cited page (not printed unless `--all`) |
| `LOOSE` | Found only when spaces and hyphens are ignored, usually a word hyphenated across a line ("cuphol-der"). Numbers must still match as written. Check it by eye |
| `MISS` | Not on the cited page. The line shows the page's first and last lines, to spot a wrong page or offset |
| `SKIP` | `localText` is `null`, so not checkable by script (counted, not printed) |
| `ERROR` | The text file cannot be read, or the page does not exist |

The command exits with 1 when any quote is `MISS` or `ERROR`. Fix the page or the quote; never drop a quote to make the check pass. `--all` prints every quote, and `--list <regex>` lists the matching quotes (by document, section, quote or flag) with their pages, which is handy when writing a card.

## 7. Write the content

- **Own words.** Cards summarize; they never quote OEM documents at length (PRD §11). Every statement on a card must be supported by its `source` or one of its `additionalSources`.
- **Cite pages, not quotes.** `reference` names the section titles and printed pages, within 240 characters, for example `"Storage, p. 312; Airbags, p. 64"`.
- **One citation per document (V12).** Within one void, a URL appears once across `source` and `additionalSources`; list every page it supports in that one `reference`, and never drop a checked page to shorten it. `validate:content` fails on a repeat and names the void and the URL.
- `verificationLevel` is `oem_documented`, with `accessedDate` from the sidecar and `lastVerified` set to the day you checked.
- Profile identity (generation, model years, powertrains, platform) comes from `identitySources`, which must be OEM documents.
- Every platform and vehicle void has a `pin` (docs/SCHEMA.md §3.10). Take its side only from the cited sources; when they do not state one, or it differs by year or version, use `not_stated`.
- Every void has a `brief`: one line from the card's own text on how the spot opens (docs/SCHEMA.md §4.3). Write it last, and add nothing the card does not say.
- Hazards first: declare every hazard the documents support (docs/SCHEMA.md §3.2). Enclosed reach-in spaces get `blind_reach_sharps`.
- Run `npm run validate:content`, then the checks in [CLAUDE.md](../CLAUDE.md#definition-of-done).

## 8. Open the pull request

- One vehicle generation or platform per PR.
- In the description, list every source (title, publisher, URL, printed pages) and how you checked it, for example: "check-quotes: 120 OK, 3 LOOSE checked by eye, 0 MISS; 4 drawing labels read from rendered pages".
- Do not paste quotes files or long quotes into the PR. Do not commit anything from `.sources/`.
- Anything you could not verify goes in the PR description as `TODO(content): …`, never into the content JSON.
