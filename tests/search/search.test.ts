import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { readContentFiles } from "@/lib/content/read";
import { validateContent } from "@/lib/content/validate";
import { createCatalogSearch, fuzziness, parseQuery, type CatalogSearch } from "@/lib/search";
import { buildSearchDataset } from "@/lib/search-dataset";

const GRAND_CARAVAN = "vehicle:dodge/grand-caravan/2011-2020-gen5";

/** Searches the committed content, so these tests also pin the real alias table. */
let catalog: CatalogSearch;

beforeAll(() => {
  const { files, errors, warnings } = readContentFiles(path.join(process.cwd(), "content"));
  const { content } = validateContent(files, errors, warnings);
  if (content === null) throw new Error("committed content must be valid");
  catalog = createCatalogSearch(buildSearchDataset(content));
});

const topId = (query: string) => catalog.search(query).hits[0]?.doc.id;

describe("parseQuery", () => {
  it("lowercases, strips punctuation and accents, and pulls out the model year", () => {
    expect(parseQuery("  2016 GRAND-Caravan!! ")).toEqual({
      raw: "  2016 GRAND-Caravan!! ",
      tokens: ["grand", "caravan"],
      year: 2016,
      compact: "grandcaravan",
    });
    expect(parseQuery("Citroën").tokens).toEqual(["citroen"]);
  });

  it("ignores 4-digit numbers outside the model-year range", () => {
    expect(parseQuery("ram 1500").year).toBeNull();
    expect(parseQuery("ram 1500").tokens).toEqual(["ram", "1500"]);
  });
});

describe("fuzziness", () => {
  it.each([
    ["vw", 0],
    ["f150", 0],
    ["1500", 0],
    ["dodgegrandcaravan2", 0],
    ["chevy", 1],
    ["caravan", 1],
    ["silverado", 2],
  ])("%s → %d edits", (term, edits) => {
    expect(fuzziness(term)).toBe(edits);
  });
});

describe("alias search", () => {
  it.each([
    ["chevy", "make:chevrolet"],
    ["vw", "make:volkswagen"],
    ["subie", "make:subaru"],
    ["bimmer", "make:bmw"],
    ["merc", "make:mercedes-benz"],
    ["f150", "model:ford/f-150"],
    ["crv", "model:honda/cr-v"],
    ["rav 4", "model:toyota/rav4"],
    ["4runner", "model:toyota/4runner"],
    ["ram 1500", "model:ram/1500"],
    ["caravan", GRAND_CARAVAN],
    ["truck", "baseline:pickup"],
    ["crossover", "baseline:suv"],
    ["phev", "baseline:ev_hybrid"],
    ["burban", "model:chevrolet/suburban"],
    ["express van", "model:chevrolet/express"],
    ["silverado 2500", "model:chevrolet/silverado-hd"],
    ["silverado 3500", "model:chevrolet/silverado-hd"],
    ["t&c", "model:chrysler/town-and-country"],
    ["town and country", "model:chrysler/town-and-country"],
    ["econoline", "model:ford/e-series"],
    ["e350", "model:ford/e-series"],
    ["e-350", "model:ford/e-series"],
    ["f450", "model:ford/super-duty"],
    ["cx-50", "model:mazda/cx-50"],
    ["f250", "model:ford/super-duty"],
    ["f-350", "model:ford/super-duty"],
    ["transit van", "model:ford/transit"],
    ["savana van", "model:gmc/savana"],
    ["sierra 2500", "model:gmc/sierra-hd"],
    ["hrv", "model:honda/hr-v"],
    ["cx5", "model:mazda/cx-5"],
    ["cx-9", "model:mazda/cx-9"],
    ["sprinter van", "model:mercedes-benz/sprinter"],
    ["ram 3500", "model:ram/3500"],
    ["promaster van", "model:ram/promaster"],
    ["model3", "model:tesla/model-3"],
    ["models", "model:tesla/model-s"],
    ["modelx", "model:tesla/model-x"],
    ["modely", "model:tesla/model-y"],
    ["titan xd", "model:nissan/titan"],
  ])("%s → %s", (query, expected) => {
    expect(topId(query)).toBe(expected);
  });
});

describe("everyday patrol queries", () => {
  it.each([
    ["chevy tahoe", "model:chevrolet/tahoe", "suv"],
    ["2019 camry", "model:toyota/camry", "sedan"],
    ["honda civic", "model:honda/civic", "sedan"],
    ["ford transit", "model:ford/transit", "cargo_van"],
    ["jeep wrangler", "model:jeep/wrangler", "suv"],
    ["tesla model 3", "model:tesla/model-3", "sedan"],
    ["ram 2500", "model:ram/2500", "pickup"],
    ["prius", "model:toyota/prius", "sedan"],
    // Discontinued models still common on patrol.
    ["impala", "model:chevrolet/impala", "sedan"],
    ["chevy malibu", "model:chevrolet/malibu", "sedan"],
    // Bare names: "dodge …" also lists the Grand Caravan profile, so hasProfileMatch would be true.
    ["challenger", "model:dodge/challenger", "sedan"],
    ["journey", "model:dodge/journey", "suv"],
    ["crown vic", "model:ford/crown-victoria", "sedan"],
    ["ford edge", "model:ford/edge", "suv"],
    ["ford escape", "model:ford/escape", "suv"],
    ["ford focus", "model:ford/focus", "sedan"],
    ["fusion", "model:ford/fusion", "sedan"],
    ["ford taurus", "model:ford/taurus", "sedan"],
    ["transit connect", "model:ford/transit-connect", "cargo_van"],
    ["kia sedona", "model:kia/sedona", "minivan"],
    ["nissan titan", "model:nissan/titan", "pickup"],
    ["subaru legacy", "model:subaru/legacy", "sedan"],
  ])("%j → %s and the %s guide, with no profile", (query, id, bodyType) => {
    const response = catalog.search(query);

    expect(response.hits[0]?.doc.id).toBe(id);
    expect(response.hits[0]?.doc.bodyType).toBe(bodyType);
    expect(response.hasProfileMatch).toBe(false);
  });

  it("says a model year has no profile yet rather than implying coverage", () => {
    expect(catalog.search("2019 camry").hits[0]?.yearNote).toBe("No model-specific profile yet.");
  });
});

describe("messy queries", () => {
  it.each([
    ["GRAND-caravan!!!", GRAND_CARAVAN],
    ["  dodge   grand caravan ", GRAND_CARAVAN],
    ["dodge grnad caravan", GRAND_CARAVAN],
    ["grandcaravan", GRAND_CARAVAN],
    ["F-150", "model:ford/f-150"],
    ["f 150", "model:ford/f-150"],
    ["cr-v", "model:honda/cr-v"],
    ["Mercedes Benz", "make:mercedes-benz"],
    ["minivn", "baseline:minivan"],
  ])("%j → %s", (query, expected) => {
    expect(topId(query)).toBe(expected);
  });

  it.each(["", "   ", "!!!", "2016"])("returns nothing for %j", (query) => {
    expect(catalog.search(query).hits).toEqual([]);
  });

  it("returns nothing for an unknown vehicle", () => {
    expect(catalog.search("zzqx").hits).toEqual([]);
  });
});

describe("year-to-generation matching", () => {
  it("resolves a year inside the range straight to the generation profile", () => {
    const response = catalog.search("2016 grand caravan");

    expect(response.hits[0]?.doc.id).toBe(GRAND_CARAVAN);
    expect(response.hits.map((hit) => hit.doc.id)).not.toContain("baseline:cargo_van");
    expect(response.hits[0]?.doc.subtitle).toContain("2011–2020");
    expect(response.hasProfileMatch).toBe(true);
  });

  it.each(["2011 caravan", "caravan 2020"])("accepts the first and last model years (%s)", (query) => {
    expect(topId(query)).toBe(GRAND_CARAVAN);
  });

  it("drops the profile for a year outside its range and explains why", () => {
    const response = catalog.search("2009 grand caravan");

    expect(response.hasProfileMatch).toBe(false);
    expect(response.hits.map((hit) => hit.doc.id)).not.toContain(GRAND_CARAVAN);
    expect(response.hits[0]?.doc.id).toBe("model:dodge/grand-caravan");
    expect(response.hits[0]?.yearNote).toBe("No verified profile for 2009. Profiles cover 2011–2020.");
  });

  it("notes when a model has no profile at all", () => {
    const hit = catalog.search("2019 f150").hits[0];

    expect(hit?.doc.id).toBe("model:ford/f-150");
    expect(hit?.yearNote).toBe("No model-specific profile yet.");
  });

  it("reports no profile match for a model without profiles", () => {
    expect(catalog.search("crv").hasProfileMatch).toBe(false);
  });
});
