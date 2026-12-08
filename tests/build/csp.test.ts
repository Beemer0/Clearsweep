import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyContentSecurityPolicy,
  buildContentSecurityPolicy,
  checkExportPolicies,
  findPolicyProblems,
  inlineScriptHashes,
  injectContentSecurityPolicy,
  unrecognizedInlineScripts,
} from "@/lib/build/csp";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { useTempExports } from "../support/temp-export";

// Published SHA-256 test vectors (base64), so the tests do not re-implement the hashing.
const EMPTY_HASH = "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='";
const ALERT_HASH = "'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='";

const HEAD = '<meta charSet="utf-8"/><meta name="viewport" content="width=device-width"/>';
const page = (head: string, body = "") => `<!DOCTYPE html><html lang="en"><head>${head}</head><body>${body}</body></html>`;

// The inline script shapes a Next.js export contains, plus the theme script.
const THEME = `<script id="theme-init">${THEME_INIT_SCRIPT}</script>`;
const FLIGHT_INIT = "<script>(self.__next_f=self.__next_f||[]).push([0])</script>";
const FLIGHT_CHUNK = '<script>self.__next_f.push([1,"payload"])</script>';
const BOOTSTRAP = '<script id="_R_">(globalThis["TURBOPACK"] || (globalThis["TURBOPACK"] = [])).push({"otherChunks":[]})</script>';
const NEXT_PAGE = page(`${HEAD}${THEME}<script src="/_next/static/a.js" async=""></script>`, `${FLIGHT_INIT}${FLIGHT_CHUNK}${BOOTSTRAP}`);

describe("inlineScriptHashes", () => {
  it("hashes every inline script and skips external ones", () => {
    const html = page(`${HEAD}<script src="/_next/static/a.js" async=""></script><script>alert(1)</script>`, '<script id="_R_"></script>');

    expect(inlineScriptHashes(html)).toEqual([ALERT_HASH, EMPTY_HASH]);
  });

  it("lists a repeated script once", () => {
    expect(inlineScriptHashes(page(HEAD, "<script>alert(1)</script><script>alert(1)</script>"))).toEqual([ALERT_HASH]);
  });

  it("returns nothing for a page without inline scripts", () => {
    expect(inlineScriptHashes(page(HEAD, "<noscript>Enable JavaScript</noscript>"))).toEqual([]);
  });

  it("hashes line endings the way the browser sees them (CRLF and CR become LF)", () => {
    const lf = inlineScriptHashes(page(HEAD, "<script>alert(1)\nalert(2)\n</script>"));

    expect(inlineScriptHashes(page(HEAD, "<script>alert(1)\r\nalert(2)\r</script>"))).toEqual(lf);
  });

  it("ends a script at any end tag the browser accepts", () => {
    expect(inlineScriptHashes(page(HEAD, "<script>alert(1)</script ></script>"))).toEqual([ALERT_HASH]);
  });
});

describe("unrecognizedInlineScripts", () => {
  it("accepts Next's RSC payload and bootstrap, and the exact theme script", () => {
    expect(unrecognizedInlineScripts(NEXT_PAGE)).toEqual([]);
  });

  it("names any other inline script, including a changed theme script", () => {
    const html = page(`${HEAD}<script id="theme-init">alert(1)</script>`, "<script>window.analytics=1</script>");

    expect(unrecognizedInlineScripts(html)).toEqual(['<script id="theme-init">alert(1)', "<script>window.analytics=1"]);
  });
});

describe("buildContentSecurityPolicy", () => {
  const policy = buildContentSecurityPolicy([ALERT_HASH]);

  it("allows only this origin, plus the listed inline scripts", () => {
    expect(policy).toBe(
      `default-src 'self'; script-src 'self' ${ALERT_HASH}; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'none'`,
    );
  });

  it("never allows inline code, eval or other origins", () => {
    expect(policy).not.toMatch(/unsafe-inline|unsafe-eval|\*|https?:|data:/);
  });
});

describe("injectContentSecurityPolicy", () => {
  const policy = buildContentSecurityPolicy([ALERT_HASH]);
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}"/>`;

  it("puts the policy right after the charset, before any script", () => {
    const html = page(`${HEAD}<script src="/a.js"></script>`);

    expect(injectContentSecurityPolicy(html, policy)).toBe(page(`<meta charSet="utf-8"/>${meta}<meta name="viewport" content="width=device-width"/><script src="/a.js"></script>`));
  });

  it("replaces an earlier policy, so running it twice changes nothing", () => {
    const once = injectContentSecurityPolicy(page(HEAD), policy);

    expect(injectContentSecurityPolicy(once, policy)).toBe(once);
  });

  it("fails without a charset meta to anchor the policy", () => {
    expect(() => injectContentSecurityPolicy(page('<meta name="viewport" content="x"/>'), policy)).toThrow(/charset/);
  });

  it("fails when a script comes before the charset meta", () => {
    expect(() => injectContentSecurityPolicy(page(`<script>alert(1)</script>${HEAD}`), policy)).toThrow(/before/);
  });
});

describe("findPolicyProblems", () => {
  const protect = (html: string) => injectContentSecurityPolicy(html, buildContentSecurityPolicy(inlineScriptHashes(html)));

  it("passes a page whose policy covers all its inline scripts", () => {
    expect(findPolicyProblems(protect(NEXT_PAGE))).toEqual([]);
  });

  it("reports a page without a policy", () => {
    expect(findPolicyProblems(NEXT_PAGE)).toEqual(["expected 1 Content-Security-Policy meta, found 0"]);
  });

  it("reports an inline script the policy does not allow", () => {
    const html = protect(NEXT_PAGE).replace("</body>", `${FLIGHT_CHUNK.replace("payload", "added later")}</body>`);

    expect(findPolicyProblems(html)).toEqual(['inline script not allowed by the policy: <script>self.__next_f.push([1,"added later"])']);
  });

  it("reports inline styles, which the policy blocks", () => {
    const html = protect(page(HEAD, '<p style="color:red">x</p><style>p{}</style>'));

    expect(findPolicyProblems(html)).toEqual(["inline style attribute or <style> tag (blocked by the policy)"]);
  });
});

describe("applyContentSecurityPolicy and checkExportPolicies", () => {
  const { makeOut, read } = useTempExports("clearsweep-csp-");

  it("gives every exported page a policy with its own inline script hashes", () => {
    const suvPage = page(HEAD, FLIGHT_CHUNK);
    const out = makeOut({ "index.html": NEXT_PAGE, "baselines/suv/index.html": suvPage, "baselines/suv/index.txt": "rsc payload" });

    expect(applyContentSecurityPolicy(out)).toBe(2);
    expect(read(out, "baselines/suv/index.html")).toContain(`script-src 'self' ${inlineScriptHashes(suvPage).join(" ")};`);
    expect(read(out, "baselines/suv/index.txt")).toBe("rsc payload");
    expect(checkExportPolicies(out)).toEqual([]);
  });

  it("reports pages that ship without a policy", () => {
    const out = makeOut({ "index.html": NEXT_PAGE });

    expect(checkExportPolicies(out)).toEqual(["index.html: expected 1 Content-Security-Policy meta, found 0"]);
  });

  it("fails when there is no export to protect", () => {
    expect(() => applyContentSecurityPolicy(path.join(os.tmpdir(), "clearsweep-missing-out"))).toThrow(/not found/);
    expect(() => applyContentSecurityPolicy(makeOut({ "index.txt": "rsc payload" }))).toThrow(/no HTML/);
  });

  it("names the file that cannot take a policy", () => {
    const out = makeOut({ "broken/index.html": page("<title>x</title>") });

    expect(() => applyContentSecurityPolicy(out)).toThrow(/broken[\\/]index\.html: no <meta charset>/);
  });

  it("refuses a page with an unrecognized inline script instead of allowing it", () => {
    const out = makeOut({ "index.html": page(HEAD, "<script>window.analytics=1</script>") });

    expect(() => applyContentSecurityPolicy(out)).toThrow(/index\.html: unrecognized inline script <script>window\.analytics=1/);
  });

  it("refuses a file that is not valid UTF-8 rather than rewriting it", () => {
    const out = makeOut({ "index.html": Buffer.concat([Buffer.from(page(HEAD, "<p>")), Buffer.from([0xff]), Buffer.from("</p>")]) });

    expect(() => applyContentSecurityPolicy(out)).toThrow(/index\.html: .*UTF-8/);
  });
});
