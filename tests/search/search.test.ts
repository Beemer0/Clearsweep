import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { readContentFiles } from "@/lib/content/read";
import { validateContent } from "@/lib/content/validate";
import { correctSwap, createCatalogSearch, fuzziness, parseQuery, type CatalogSearch } from "@/lib/search";
import { buildSearchDataset } from "@/lib/search-dataset";

const GRAND_CARAVAN = "vehicle:dodge/grand-caravan/2011-2020-gen5";
const RAM_1500_DT = "vehicle:ram/1500/2019-present-dt";
const RAM_1500_CLASSIC = "vehicle:ram/1500-classic/2019-2024-ds";
const CRV_GEN6 = "vehicle:honda/cr-v/2023-2027-gen6";
const CRV_GEN5 = "vehicle:honda/cr-v/2017-2022-gen5";
const WRANGLER_JL = "vehicle:jeep/wrangler/2018-present-jl";
const MODEL_Y_GEN1 = "vehicle:tesla/model-y/2020-2024-gen1";
const MODEL_Y_2025 = "vehicle:tesla/model-y/2025-present-2025-plus";
const MODEL_3_GEN1 = "vehicle:tesla/model-3/2017-2023-gen1";
const MODEL_3_2024 = "vehicle:tesla/model-3/2024-present-2024-plus";
const CHARGER_GEN7 = "vehicle:dodge/charger/2011-2023-gen7";
const RAV4_GEN4 = "vehicle:toyota/rav4/2013-2018-gen4";
const RAV4_GEN5 = "vehicle:toyota/rav4/2019-2025-gen5";
const F150_2021 = "vehicle:ford/f-150/2021-present-2021-platform";
const F150_2015 = "vehicle:ford/f-150/2015-2020-tfc";
const WRANGLER_JK = "vehicle:jeep/wrangler-jk/2007-2018-jk";
const CIVIC_GEN10 = "vehicle:honda/civic/2016-2021-gen10";
const CIVIC_GEN11 = "vehicle:honda/civic/2022-present-gen11";
const TRANSIT_NA = "vehicle:ford/transit/2015-present-north-america";
const EXPRESS_GMT610 = "vehicle:chevrolet/express/2003-present-gmt610";
const SPRINTER_GEN3 = "vehicle:mercedes-benz/sprinter/2019-2025-gen3";
const CAMRY_GEN8 = "vehicle:toyota/camry/2018-2024-gen8";
const CAMRY_GEN9 = "vehicle:toyota/camry/2025-present-gen9";
const PROMASTER = "vehicle:ram/promaster/2014-present-gen1";
const TAHOE_2015 = "vehicle:chevrolet/tahoe/2015-2020-my2015";
const SUBURBAN_2015 = "vehicle:chevrolet/suburban/2015-2020-my2015";
const TAHOE_2021 = "vehicle:chevrolet/tahoe/2021-present-my2021";
const SUBURBAN_2021 = "vehicle:chevrolet/suburban/2021-present-my2021";
const YUKON_2015 = "vehicle:gmc/yukon/2015-2020-my2015";
const YUKON_XL_2015 = "vehicle:gmc/yukon-xl/2015-2020-my2015";
const YUKON_2021 = "vehicle:gmc/yukon/2021-present-my2021";
const YUKON_XL_2021 = "vehicle:gmc/yukon-xl/2021-present-my2021";
const ESCALADE_GEN5 = "vehicle:cadillac/escalade/2021-present-gen5";
const OUTBACK_GEN6 = "vehicle:subaru/outback/2020-2025-gen6";
const TOWN_COUNTRY_GEN5 = "vehicle:chrysler/town-and-country/2011-2016-gen5";
const SILVERADO_2019 = "vehicle:chevrolet/silverado/2019-2026-my2019";
const SIERRA_2019 = "vehicle:gmc/sierra-1500/2019-2026-my2019";
const TUCSON_GEN4 = "vehicle:hyundai/tucson/2022-2026-gen4";
const SPORTAGE_GEN5 = "vehicle:kia/sportage/2023-present-gen5";
const PALISADE_2020 = "vehicle:hyundai/palisade/2020-2025-my2020";
const TELLURIDE_2020 = "vehicle:kia/telluride/2020-2025-my2020";
const IONIQ5_2022 = "vehicle:hyundai/ioniq-5/2022-present-my2022";
const MACH_E_2021 = "vehicle:ford/mustang-mach-e/2021-present-my2021";
const PRIUS_2023 = "vehicle:toyota/prius/2023-present-my2023";
const GRAND_CHEROKEE_WK = "vehicle:jeep/grand-cherokee-wk/2011-2022-wk";
const GRAND_CHEROKEE_GEN5 = "vehicle:jeep/grand-cherokee/2021-present-gen5";
const MAVERICK_2022 = "vehicle:ford/maverick/2022-present-my2022";
const EXPLORER_2011 = "vehicle:ford/explorer/2011-2019-my2011";
const EXPLORER_2020 = "vehicle:ford/explorer/2020-present-my2020";
const BRONCO_GEN6 = "vehicle:ford/bronco/2021-present-gen6";
const SUPER_DUTY_2023 = "vehicle:ford/super-duty/2023-present-my2023";
const COROLLA_GEN12 = "vehicle:toyota/corolla/2020-present-gen12";
const ACCORD_GEN10 = "vehicle:honda/accord/2018-2022-gen10";
const ACCORD_GEN11 = "vehicle:honda/accord/2023-present-gen11";
const HIGHLANDER_GEN3 = "vehicle:toyota/highlander/2014-2019-gen3";
const HIGHLANDER_GEN4 = "vehicle:toyota/highlander/2020-2026-gen4";
const ROGUE_GEN2 = "vehicle:nissan/rogue/2014-2020-gen2";
const ROGUE_GEN3 = "vehicle:nissan/rogue/2021-present-gen3";
const KICKS_GEN1 = "vehicle:nissan/kicks/2018-2024-gen1";
const KICKS_2025 = "vehicle:nissan/kicks/2025-present-my2025";
const SIENNA_GEN3 = "vehicle:toyota/sienna/2011-2020-gen3";
const SIENNA_GEN4 = "vehicle:toyota/sienna/2021-present-gen4";
const ODYSSEY_GEN4 = "vehicle:honda/odyssey/2011-2017-gen4";
const ODYSSEY_GEN5 = "vehicle:honda/odyssey/2018-present-gen5";
const TACOMA_GEN3 = "vehicle:toyota/tacoma/2016-2023-gen3";
const TACOMA_GEN4 = "vehicle:toyota/tacoma/2024-present-gen4";
const FOURRUNNER_GEN5 = "vehicle:toyota/4runner/2010-2024-gen5";
const FOURRUNNER_GEN6 = "vehicle:toyota/4runner/2025-present-gen6";
const GLADIATOR_2020 = "vehicle:jeep/gladiator/2020-present-my2020";
const DURANGO_GEN3 = "vehicle:dodge/durango/2011-present-gen3";
const SILVERADO_HD_2020 = "vehicle:chevrolet/silverado-hd/2020-present-my2020";
const SIERRA_HD_2020 = "vehicle:gmc/sierra-hd/2020-present-my2020";
const RAM_2500_2019 = "vehicle:ram/2500/2019-present-my2019";
const RAM_3500_2019 = "vehicle:ram/3500/2019-present-my2019";
const GRAND_HIGHLANDER_2024 = "vehicle:toyota/grand-highlander/2024-present-gen1";
const BRONCO_SPORT_2021 = "vehicle:ford/bronco-sport/2021-present-my2021";
const F150_LIGHTNING_2022 = "vehicle:ford/f-150-lightning/2022-2026-bev";
const BOLT_2017 = "vehicle:chevrolet/bolt/2017-2023-my2017";
const EXPEDITION_2018 = "vehicle:ford/expedition/2018-2024-tb8";
const TUNDRA_GEN3 = "vehicle:toyota/tundra/2022-present-gen3";
const MALIBU_2016 = "vehicle:chevrolet/malibu/2016-2025-my2016";
const LEXUS_RX_GEN5 = "vehicle:lexus/rx/2023-present-gen5";
const LEXUS_NX_GEN2 = "vehicle:lexus/nx/2022-present-gen2";
const LEXUS_GX_2024 = "vehicle:lexus/gx/2024-present-gx550";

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
    ["f150", F150_2021],
    ["crv", CRV_GEN6],
    ["rav 4", RAV4_GEN5],
    ["4runner", FOURRUNNER_GEN6],
    ["ram 1500", RAM_1500_DT],
    ["caravan", GRAND_CARAVAN],
    ["truck", "baseline:pickup"],
    ["crossover", "baseline:suv"],
    ["phev", "baseline:ev_hybrid"],
    ["burban", SUBURBAN_2021],
    ["express van", EXPRESS_GMT610],
    ["chevy express", EXPRESS_GMT610],
    ["silverado 2500", SILVERADO_HD_2020],
    ["silverado 3500", SILVERADO_HD_2020],
    ["t&c", TOWN_COUNTRY_GEN5],
    ["town and country", TOWN_COUNTRY_GEN5],
    ["econoline", "model:ford/e-series"],
    ["e350", "model:ford/e-series"],
    ["e-350", "model:ford/e-series"],
    ["f450", SUPER_DUTY_2023],
    ["cx-50", "vehicle:mazda/cx-50/2023-present-gen1"],
    ["f250", SUPER_DUTY_2023],
    ["f-350", SUPER_DUTY_2023],
    ["transit van", TRANSIT_NA],
    ["transit connect", "vehicle:ford/transit-connect/2014-2023-chc"],
    ["savana van", "vehicle:gmc/savana/2003-present-gmt610"],
    ["sierra", SIERRA_2019],
    ["sierra 2500", SIERRA_HD_2020],
    ["hrv", "vehicle:honda/hr-v/2023-present-gen2"],
    ["cx5", "vehicle:mazda/cx-5/2017-2025-gen2"],
    ["cx-9", "model:mazda/cx-9"],
    ["sprinter van", SPRINTER_GEN3],
    ["ram 3500", RAM_3500_2019],
    ["dodge ram 2500", RAM_2500_2019],
    ["bolt ev", BOLT_2017],
    ["lightning", F150_LIGHTNING_2022],
    ["expy", EXPEDITION_2018],
    ["tundra hybrid", TUNDRA_GEN3],
    ["rx350", LEXUS_RX_GEN5],
    ["nx350h", LEXUS_NX_GEN2],
    ["gx550", LEXUS_GX_2024],
    ["promaster van", PROMASTER],
    ["model3", MODEL_3_2024],
    ["models", "vehicle:tesla/model-s/2021-2026-2021-plus"],
    ["modelx", "vehicle:tesla/model-x/2021-2026-2021-plus"],
    ["modely", MODEL_Y_2025],
    ["escalade esv", ESCALADE_GEN5],
    ["prius prime", PRIUS_2023],
    ["grand cherokee l", GRAND_CHEROKEE_GEN5],
    ["titan xd", "model:nissan/titan"],
  ])("%s → %s", (query, expected) => {
    expect(topId(query)).toBe(expected);
  });
});

describe("queries that reach a vehicle page", () => {
  it.each([
    ["2016 ford escape", "vehicle:ford/escape/2013-2019-tm2"],
    ["2019 escape", "vehicle:ford/escape/2013-2019-tm2"],
    ["fusion", "vehicle:ford/fusion/2013-2020-cc7"],
    ["2018 ford fusion hybrid", "vehicle:ford/fusion/2013-2020-cc7"],
    ["tesla model s", "vehicle:tesla/model-s/2021-2026-2021-plus"],
    ["2016 model s", "vehicle:tesla/model-s/2012-2020-gen1"],
    ["model x", "vehicle:tesla/model-x/2021-2026-2021-plus"],
    ["2018 tesla model x", "vehicle:tesla/model-x/2016-2020-gen1"],
    ["cybertruck", "vehicle:tesla/cybertruck/2024-present-my2024"],
    ["2026 tesla cybertruck", "vehicle:tesla/cybertruck/2024-present-my2024"],
    ["jeep compass", "vehicle:jeep/compass/2017-present-mp"],
    ["2019 jeep compass", "vehicle:jeep/compass/2017-present-mp"],
    ["challenger", "vehicle:dodge/challenger/2008-2023-lc-la"],
    ["2012 dodge challenger", "vehicle:dodge/challenger/2008-2023-lc-la"],
    ["chrysler 300", "vehicle:chrysler/300/2011-2023-lx"],
    ["2018 chrysler 300", "vehicle:chrysler/300/2011-2023-lx"],
    ["chrysler voyager", "vehicle:chrysler/voyager/2020-2026-ru"],
    ["2022 voyager", "vehicle:chrysler/voyager/2020-2026-ru"],
    ["journey", "vehicle:dodge/journey/2009-2020-jc"],
    ["2015 dodge journey", "vehicle:dodge/journey/2009-2020-jc"],
    ["ford focus", "vehicle:ford/focus/2012-2018-my2012"],
    ["2016 focus", "vehicle:ford/focus/2012-2018-my2012"],
    ["focus electric", "vehicle:ford/focus/2012-2018-my2012"],
    ["hyundai kona", "vehicle:hyundai/kona/2024-present-gen2"],
    ["2025 kona electric", "vehicle:hyundai/kona/2024-present-gen2"],
    ["kia soul", "vehicle:kia/soul/2020-2025-gen3"],
    ["2022 kia soul", "vehicle:kia/soul/2020-2025-gen3"],
    ["kia seltos", "vehicle:kia/seltos/2021-2026-my2021"],
    ["2023 seltos", "vehicle:kia/seltos/2021-2026-my2021"],
    ["subaru ascent", "vehicle:subaru/ascent/2019-present-my2019"],
    ["2021 ascent", "vehicle:subaru/ascent/2019-present-my2019"],
    ["lexus es", "vehicle:lexus/es/2019-2025-gen7"],
    ["2021 lexus es", "vehicle:lexus/es/2019-2025-gen7"],
    ["cadillac lyriq", "vehicle:cadillac/lyriq/2023-present-my2023"],
    ["2024 lyriq", "vehicle:cadillac/lyriq/2023-present-my2023"],
    ["cadillac xt5", "vehicle:cadillac/xt5/2017-2026-my2017"],
    ["2019 xt5", "vehicle:cadillac/xt5/2017-2026-my2017"],
    ["buick envision", "vehicle:buick/envision/2021-present-my2021"],
    ["2023 envision", "vehicle:buick/envision/2021-present-my2021"],
    ["buick envista", "vehicle:buick/envista/2024-present-my2024"],
    ["2025 envista", "vehicle:buick/envista/2024-present-my2024"],
    ["2016 silverado", "vehicle:chevrolet/silverado/2014-2018-my2014"],
    ["2018 chevy silverado 1500", "vehicle:chevrolet/silverado/2014-2018-my2014"],
    ["2014 gmc sierra", "vehicle:gmc/sierra-1500/2014-2018-my2014"],
    ["impala", "vehicle:chevrolet/impala/2014-2020-my2014"],
    ["2017 chevy impala", "vehicle:chevrolet/impala/2014-2020-my2014"],
    ["chevy cruze", "vehicle:chevrolet/cruze/2016-2019-my2016"],
    ["2018 cruze", "vehicle:chevrolet/cruze/2016-2019-my2016"],
    ["chevy trailblazer", "vehicle:chevrolet/trailblazer/2021-present-my2021"],
    ["2023 trailblazer", "vehicle:chevrolet/trailblazer/2021-present-my2021"],
    ["chevy blazer", "vehicle:chevrolet/blazer/2019-present-my2019"],
    ["2021 blazer", "vehicle:chevrolet/blazer/2019-present-my2019"],
    ["chevy trax", "vehicle:chevrolet/trax/2024-present-my2024"],
    ["2025 trax", "vehicle:chevrolet/trax/2024-present-my2024"],
    ["gmc acadia", "vehicle:gmc/acadia/2024-present-my2024"],
    ["2025 acadia denali", "vehicle:gmc/acadia/2024-present-my2024"],
    ["gmc terrain", "vehicle:gmc/terrain/2025-present-my2025"],
    ["2026 terrain", "vehicle:gmc/terrain/2025-present-my2025"],
  ])("%j opens %s", (query, id) => {
    expect(topId(query)).toBe(id);
  });
});

describe("everyday queries", () => {
  it.each([
    ["2019 elantra", "model:hyundai/elantra", "sedan"],
    ["promaster city", "model:ram/promaster-city", "cargo_van"],
    // Discontinued models still common on the road.
    ["crown vic", "model:ford/crown-victoria", "sedan"],
    ["ford taurus", "model:ford/taurus", "sedan"],
    ["kia sedona", "model:kia/sedona", "minivan"],
    ["nissan titan", "model:nissan/titan", "pickup"],
    ["subaru legacy", "model:subaru/legacy", "sedan"],
    ["nissan versa", "model:nissan/versa", "sedan"],
  ])("%j → %s and the %s guide, with no profile", (query, id, bodyType) => {
    const response = catalog.search(query);

    expect(response.hits[0]?.doc.id).toBe(id);
    expect(response.hits[0]?.doc.bodyType).toBe(bodyType);
    expect(response.hasProfileMatch).toBe(false);
  });

  it("says a model year has no profile yet rather than implying coverage", () => {
    expect(catalog.search("2019 versa").hits[0]?.yearNote).toBe("No page yet.");
    expect(catalog.search("2019 elantra").hits[0]?.yearNote).toBe("No page for 2019. We have 2021–2026.");
  });

  it("keeps a predecessor's name from reaching its successor's profile: \"kia sedona\" is not the Carnival", () => {
    const response = catalog.search("kia sedona");

    expect(response.hits.map((hit) => hit.doc.id)).not.toContain("vehicle:kia/carnival/2022-present-my2022");
    expect(response.hasProfileMatch).toBe(false);
  });
});

describe("correctSwap", () => {
  const VOCABULARY = ["grand", "caravan", "f150", "ram"];

  it("fixes one pair of swapped neighboring letters to a catalog word", () => {
    expect(correctSwap("grnad", VOCABULARY)).toBe("grand");
    expect(correctSwap("cararvan", VOCABULARY)).toBe("cararvan");
  });

  it.each([
    ["grand", "a catalog word"],
    ["cara", "the start of a catalog word, still being typed"],
    ["rma", "a word too short to judge"],
    ["f510", "a word with digits, which must match exactly"],
    ["zzqx", "a word with no swap in the catalog"],
  ])("leaves %j alone: %s", (word) => {
    expect(correctSwap(word, VOCABULARY)).toBe(word);
  });
});

describe("multi-word queries match every word", () => {
  const GRAND_CARAVAN_IDS = [GRAND_CARAVAN, "model:dodge/grand-caravan"];
  const ids = (query: string) => catalog.search(query).hits.map((hit) => hit.doc.id);

  it.each([
    ["2016 dodge challenger", "vehicle:dodge/challenger/2008-2023-lc-la"],
    ["dodge challenger", "vehicle:dodge/challenger/2008-2023-lc-la"],
    ["dodge journey", "vehicle:dodge/journey/2009-2020-jc"],
  ])("%j → %s, without the Grand Caravan profile of the same make", (query, id) => {
    const response = catalog.search(query);

    expect(response.hits[0]?.doc.id).toBe(id);
    expect(ids(query).filter((hit) => GRAND_CARAVAN_IDS.includes(hit))).toEqual([]);
  });

  it("finds the Durango profile, not the Grand Caravan, for \"2016 dodge durango\"", () => {
    expect(topId("2016 dodge durango")).toBe(DURANGO_GEN3);
    expect(ids("2016 dodge durango").filter((hit) => GRAND_CARAVAN_IDS.includes(hit))).toEqual([]);
  });

  it("finds the Charger profile, not the Grand Caravan, for \"dodge charger\"", () => {
    expect(topId("dodge charger")).toBe(CHARGER_GEN7);
    expect(ids("dodge charger").filter((hit) => GRAND_CARAVAN_IDS.includes(hit))).toEqual([]);
  });

  it.each([
    ["silverado 1500", SILVERADO_2019],
    ["chevy silverado 1500", SILVERADO_2019],
    ["chevy silverado 2500", SILVERADO_HD_2020],
  ])("%j → %s: a make, then a model alias", (query, id) => {
    expect(topId(query)).toBe(id);
  });

  it.each(["dodge dart", "2016 dodge dart"])("%j, a model not in the registry, falls back to the make only", (query) => {
    const response = catalog.search(query);

    expect(response.hits[0]?.doc.id).toBe("make:dodge");
    expect(response.hits.every((hit) => hit.doc.kind === "make" || hit.doc.kind === "baseline")).toBe(true);
    expect(response.hasProfileMatch).toBe(false);
  });

  it("still lists a make's profile when the query names only the make", () => {
    expect(ids("dodge")).toContain(GRAND_CARAVAN);
  });

  it.each([
    ["grand caravan sxt", GRAND_CARAVAN],
    ["dodge grand caravan sxt", GRAND_CARAVAN],
    ["ford f150 xlt", F150_2021],
    ["2019 ford f150 xlt", F150_2015],
    ["crown vic blue", "model:ford/crown-victoria"],
    ["dodge charger blue", CHARGER_GEN7],
    ["dodge ram 1500", RAM_1500_DT],
  ])("%j: words the catalog does not know (trims, colors) never hide the model the rest names", (query, id) => {
    expect(topId(query)).toBe(id);
  });

  it("keeps a profile found despite an unknown word", () => {
    expect(catalog.search("dodge grand caravan sxt").hasProfileMatch).toBe(true);
  });

  it.each(["dodge blue", "dodge charger blue"])("%j never reaches the Grand Caravan through the make word alone", (query) => {
    expect(ids(query).filter((hit) => GRAND_CARAVAN_IDS.includes(hit))).toEqual([]);
  });

  it.each([
    ["civic lx 10th", [CIVIC_GEN10, CIVIC_GEN11]],
    ["honda civic lx 10th", [CIVIC_GEN10, CIVIC_GEN11]],
    ["accord touring 10th", [ACCORD_GEN10, ACCORD_GEN11]],
    ["camry se 8th", [CAMRY_GEN8, CAMRY_GEN9]],
  ])("%j: an unknown word never cancels the one that puts a generation first", (query, expected) => {
    expect(ids(query)).toEqual(expected);
  });

  it("keeps every generation when a word is in one label only: \"f150 crew cab\", \"camry hybrid se\"", () => {
    expect(ids("f150 crew cab")).toEqual(expect.arrayContaining([F150_2021, F150_2015]));
    expect(ids("camry hybrid se")).toEqual(expect.arrayContaining([CAMRY_GEN8, CAMRY_GEN9]));
  });

  it.each([
    ["2019 tacoma hybrid", [TACOMA_GEN3]],
    ["accord ex", [ACCORD_GEN11, ACCORD_GEN10]],
    ["civic lx", [CIVIC_GEN11, CIVIC_GEN10]],
  ])("%j lists the named model only, not others that share a word with the query", (query, expected) => {
    expect(ids(query)).toEqual(expected);
  });

  it.each([
    ["2013 jeep wrangler sport", "2013 jeep wrangler"],
    ["2020 ram 1500 blue", "2020 ram 1500"],
    ["highlander blue", "highlander"],
    ["cx-5 hybrid", "cx-5"],
  ])("%j lists what %j does, the models that share its name included", (query, name) => {
    expect(ids(query)).toEqual(ids(name));
  });

  it("keeps to the make in the query when a model of another make has the same number", () => {
    expect(topId("chevy 1500 lt")).toBe(SILVERADO_2019);
    expect(topId("ram 1500 lt")).toBe(RAM_1500_DT);
  });

  it("reports no profile match when only the make word is known", () => {
    expect(catalog.search("dodge blue").hasProfileMatch).toBe(false);
  });

  it("does not turn a body-type phrase into a near-miss model: \"cargo van\" is not the Caravan", () => {
    const response = catalog.search("cargo van");

    expect(response.hits[0]?.doc.id).toBe("baseline:cargo_van");
    expect(ids("cargo van").filter((hit) => GRAND_CARAVAN_IDS.includes(hit))).toEqual([]);
    expect(response.hasProfileMatch).toBe(false);
  });
});

describe("vehicle profiles", () => {
  it("resolves a Ram 1500 model year to the DT profile", () => {
    const response = catalog.search("2021 ram 1500");

    expect(response.hits[0]?.doc.id).toBe(RAM_1500_DT);
    expect(response.hasProfileMatch).toBe(true);
  });

  it("resolves a Ridgeline model year to its second-generation profile", () => {
    const response = catalog.search("2020 honda ridgeline");

    expect(response.hits[0]?.doc.id).toBe("vehicle:honda/ridgeline/2017-present-gen2");
    expect(response.hasProfileMatch).toBe(true);
  });

  it("resolves a CR-V model year to its generation's profile, and explains a year neither covers", () => {
    expect(topId("2024 honda cr-v")).toBe(CRV_GEN6);
    expect(topId("2019 honda cr-v")).toBe(CRV_GEN5);
    const later = catalog.search("2028 cr-v");
    expect(later.hits[0]?.doc.id).toBe("model:honda/cr-v");
    expect(later.hits[0]?.yearNote).toBe("No page for 2028. We have 2017–2022, 2023–2027.");
    expect(later.hasProfileMatch).toBe(false);
  });

  it("resolves a Wrangler model year to the JL profile and keeps the Wrangler JK apart", () => {
    expect(topId("2020 jeep wrangler")).toBe(WRANGLER_JL);
    const jk = catalog.search("wrangler jk");
    expect(jk.hits[0]?.doc.id).toBe(WRANGLER_JK);
    expect(jk.hits.map((hit) => hit.doc.id)).not.toContain(WRANGLER_JL);
  });

  it("resolves a Pacifica model year to its 2017–present profile", () => {
    const response = catalog.search("2020 chrysler pacifica");

    expect(response.hits[0]?.doc.id).toBe("vehicle:chrysler/pacifica/2017-present-gen2");
    expect(response.hasProfileMatch).toBe(true);
  });

  it("resolves a Model Y year to the profile that covers it and explains an earlier year", () => {
    expect(topId("2022 tesla model y")).toBe(MODEL_Y_GEN1);
    expect(topId("2025 model y")).toBe(MODEL_Y_2025);
    const earlier = catalog.search("2019 model y");
    expect(earlier.hits[0]?.doc.id).toBe("model:tesla/model-y");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2019. We have 2020–2024, 2025–now.");
  });

  it("resolves a Model 3 year to the profile that covers it and explains an earlier year", () => {
    expect(topId("2019 tesla model 3")).toBe(MODEL_3_GEN1);
    expect(topId("2024 model 3")).toBe(MODEL_3_2024);
    const earlier = catalog.search("2016 model 3");
    expect(earlier.hits[0]?.doc.id).toBe("model:tesla/model-3");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2016. We have 2017–2023, 2024–now.");
  });

  it("resolves a Charger year to the 2011–2023 profile and explains a later year", () => {
    expect(topId("2016 dodge charger")).toBe(CHARGER_GEN7);
    const later = catalog.search("2024 charger");
    expect(later.hits[0]?.doc.id).toBe("model:dodge/charger");
    expect(later.hits[0]?.yearNote).toBe("No page for 2024. We have 2011–2023.");
  });

  it("resolves RAV4 years to the 4th or 5th generation and explains a later year", () => {
    expect(topId("2021 toyota rav4")).toBe(RAV4_GEN5);
    expect(topId("2016 rav4 hybrid")).toBe(RAV4_GEN4);
    const later = catalog.search("2026 rav4");
    expect(later.hits[0]?.doc.id).toBe("model:toyota/rav4");
    expect(later.hits[0]?.yearNote).toBe("No page for 2026. We have 2013–2018, 2019–2025.");
  });

  it("resolves Civic years to the 10th or 11th generation and explains an earlier year", () => {
    expect(topId("honda civic")).toBe(CIVIC_GEN11);
    expect(topId("2025 civic hybrid")).toBe(CIVIC_GEN11);
    expect(topId("2021 civic")).toBe(CIVIC_GEN10);
    const earlier = catalog.search("2015 civic");
    expect(earlier.hits[0]?.doc.id).toBe("model:honda/civic");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2015. We have 2016–2021, 2022–now.");
  });

  it("resolves a Transit or E-Transit year to the 2015–present profile, never the Transit Connect", () => {
    expect(topId("2019 ford transit")).toBe(TRANSIT_NA);
    expect(topId("e-transit")).toBe(TRANSIT_NA);
    expect(topId("transit connect")).toBe("vehicle:ford/transit-connect/2014-2023-chc");
    const earlier = catalog.search("2014 transit");
    expect(earlier.hits[0]?.doc.id).toBe("model:ford/transit");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2014. We have 2015–now.");
  });

  it("resolves a Sprinter year to the 2019–2025 profile and explains a later year", () => {
    expect(topId("2020 mercedes sprinter")).toBe(SPRINTER_GEN3);
    const later = catalog.search("2026 sprinter");
    expect(later.hits[0]?.doc.id).toBe("model:mercedes-benz/sprinter");
    expect(later.hits[0]?.yearNote).toBe("No page for 2026. We have 2019–2025.");
  });

  it("resolves Camry years to the eighth or ninth generation and explains an earlier year", () => {
    expect(topId("2019 camry")).toBe(CAMRY_GEN8);
    expect(topId("2022 toyota camry hybrid")).toBe(CAMRY_GEN8);
    expect(topId("2025 camry")).toBe(CAMRY_GEN9);
    const earlier = catalog.search("2017 camry");
    expect(earlier.hits[0]?.doc.id).toBe("model:toyota/camry");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2017. We have 2018–2024, 2025–now.");
  });

  it("resolves gas and electric ProMaster years to the 2014–present profile", () => {
    expect(topId("2018 ram promaster")).toBe(PROMASTER);
    expect(topId("2025 promaster ev")).toBe(PROMASTER);
    expect(topId("promaster city")).toBe("model:ram/promaster-city");
    const earlier = catalog.search("2013 promaster");
    expect(earlier.hits[0]?.doc.id).toBe("model:ram/promaster");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2013. We have 2014–now.");
  });

  it("resolves Tahoe and Suburban years to their profiles, each to its own model", () => {
    expect(topId("chevy tahoe")).toBe(TAHOE_2021);
    expect(topId("2023 chevrolet suburban")).toBe(SUBURBAN_2021);
    expect(topId("2020 tahoe")).toBe(TAHOE_2015);
    expect(topId("2016 suburban")).toBe(SUBURBAN_2015);
    const earlier = catalog.search("2014 tahoe");
    expect(earlier.hits[0]?.doc.id).toBe("model:chevrolet/tahoe");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2014. We have 2015–2020, 2021–now.");
  });

  it("resolves Yukon and Yukon XL years to their profiles, each to its own model", () => {
    expect(topId("gmc yukon")).toBe(YUKON_2021);
    expect(topId("2024 yukon xl")).toBe(YUKON_XL_2021);
    expect(topId("2027 gmc yukon xl denali")).toBe(YUKON_XL_2021);
    expect(topId("2019 yukon")).toBe(YUKON_2015);
    expect(topId("2017 yukon xl")).toBe(YUKON_XL_2015);
    const earlier = catalog.search("2014 yukon");
    expect(earlier.hits[0]?.doc.id).toBe("model:gmc/yukon");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2014. We have 2015–2020, 2021–now.");
  });

  it("resolves Escalade and Escalade ESV years to the fifth-generation profile", () => {
    expect(topId("cadillac escalade")).toBe(ESCALADE_GEN5);
    expect(topId("2025 escalade esv")).toBe(ESCALADE_GEN5);
    const earlier = catalog.search("2020 escalade");
    expect(earlier.hits[0]?.doc.id).toBe("model:cadillac/escalade");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2020. We have 2021–now.");
  });


  it("resolves Durango years to the third-generation profile", () => {
    expect(topId("dodge durango")).toBe(DURANGO_GEN3);
    expect(topId("2027 durango srt hellcat")).toBe(DURANGO_GEN3);
    const earlier = catalog.search("2010 durango");
    expect(earlier.hits[0]?.doc.id).toBe("model:dodge/durango");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2010. We have 2011–now.");
  });


  it("resolves Gladiator years to the 2020–present profile", () => {
    expect(topId("jeep gladiator")).toBe(GLADIATOR_2020);
    expect(topId("2024 gladiator rubicon")).toBe(GLADIATOR_2020);
    const earlier = catalog.search("2019 gladiator");
    expect(earlier.hits[0]?.doc.id).toBe("model:jeep/gladiator");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2019. We have 2020–now.");
  });


  it("resolves 4Runner years to the fifth or sixth generation and notes earlier years", () => {
    expect(topId("toyota 4runner")).toBe(FOURRUNNER_GEN6);
    expect(topId("2025 4runner")).toBe(FOURRUNNER_GEN6);
    expect(topId("2016 4runner")).toBe(FOURRUNNER_GEN5);
    const earlier = catalog.search("2009 4runner");
    expect(earlier.hits[0]?.doc.id).toBe("model:toyota/4runner");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2009. We have 2010–2024, 2025–now.");
  });


  it("resolves Tacoma years to the third or fourth generation and notes earlier years", () => {
    expect(topId("toyota tacoma")).toBe(TACOMA_GEN4);
    expect(topId("2024 tacoma")).toBe(TACOMA_GEN4);
    expect(topId("2019 tacoma double cab")).toBe(TACOMA_GEN3);
    // Only the newer generation's label says "hybrid": the year must not leave the search empty.
    expect(topId("2019 tacoma hybrid")).toBe(TACOMA_GEN3);
    expect(topId("2019 toyota tacoma hybrid sr5")).toBe(TACOMA_GEN3);
    const earlier = catalog.search("2015 tacoma");
    expect(earlier.hits[0]?.doc.id).toBe("model:toyota/tacoma");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2015. We have 2016–2023, 2024–now.");
  });


  it("resolves Odyssey years to the 4th or 5th generation", () => {
    expect(topId("honda odyssey")).toBe(ODYSSEY_GEN5);
    expect(topId("2021 odyssey")).toBe(ODYSSEY_GEN5);
    expect(topId("2017 odyssey")).toBe(ODYSSEY_GEN4);
    const earlier = catalog.search("2010 odyssey");
    expect(earlier.hits[0]?.doc.id).toBe("model:honda/odyssey");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2010. We have 2011–2017, 2018–now.");
  });


  it("resolves Sienna years to the 3rd generation or the 4th-generation hybrid", () => {
    expect(topId("toyota sienna")).toBe(SIENNA_GEN4);
    expect(topId("2024 sienna")).toBe(SIENNA_GEN4);
    expect(topId("2020 sienna")).toBe(SIENNA_GEN3);
    const earlier = catalog.search("2010 sienna");
    expect(earlier.hits[0]?.doc.id).toBe("model:toyota/sienna");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2010. We have 2011–2020, 2021–now.");
  });


  it("resolves Rogue years to the 2nd or 3rd generation", () => {
    expect(topId("nissan rogue")).toBe(ROGUE_GEN3);
    expect(topId("2023 rogue")).toBe(ROGUE_GEN3);
    expect(topId("2018 rogue hybrid")).toBe(ROGUE_GEN2);
    const earlier = catalog.search("2013 rogue");
    expect(earlier.hits[0]?.doc.id).toBe("model:nissan/rogue");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2013. We have 2014–2020, 2021–now.");
  });


  it("resolves Kicks years to the 1st generation or the all-new 2025 profile", () => {
    expect(topId("nissan kicks")).toBe(KICKS_2025);
    expect(topId("2025 kicks")).toBe(KICKS_2025);
    expect(topId("2021 kicks")).toBe(KICKS_GEN1);
    const earlier = catalog.search("2017 kicks");
    expect(earlier.hits[0]?.doc.id).toBe("model:nissan/kicks");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2017. We have 2018–2024, 2025–now.");
  });


  it("resolves Highlander years to the 3rd or 4th generation and keeps the Grand Highlander apart", () => {
    expect(topId("toyota highlander")).toBe(HIGHLANDER_GEN4);
    expect(topId("2022 highlander hybrid")).toBe(HIGHLANDER_GEN4);
    expect(topId("2019 highlander")).toBe(HIGHLANDER_GEN3);
    expect(topId("grand highlander")).toBe(GRAND_HIGHLANDER_2024);
    const earlier = catalog.search("2013 highlander");
    expect(earlier.hits[0]?.doc.id).toBe("model:toyota/highlander");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2013. We have 2014–2019, 2020–2026.");
  });


  it("resolves Accord years to the tenth- and eleventh-generation profiles and notes earlier years", () => {
    expect(topId("honda accord")).toBe(ACCORD_GEN11);
    expect(topId("2020 accord hybrid")).toBe(ACCORD_GEN10);
    expect(topId("2023 accord")).toBe(ACCORD_GEN11);
    const earlier = catalog.search("2017 accord");
    expect(earlier.hits[0]?.doc.id).toBe("model:honda/accord");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2017. We have 2018–2022, 2023–now.");
  });


  it("resolves Corolla sedan years to the twelfth-generation profile", () => {
    expect(topId("toyota corolla")).toBe(COROLLA_GEN12);
    expect(topId("2022 corolla hybrid")).toBe(COROLLA_GEN12);
    const earlier = catalog.search("2019 corolla");
    expect(earlier.hits[0]?.doc.id).toBe("model:toyota/corolla");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2019. We have 2020–now.");
  });


  it("resolves Super Duty years to the 2023–present profile", () => {
    expect(topId("ford super duty")).toBe(SUPER_DUTY_2023);
    expect(topId("2024 f-250")).toBe(SUPER_DUTY_2023);
    const earlier = catalog.search("2022 f-350");
    expect(earlier.hits[0]?.doc.id).toBe("model:ford/super-duty");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2022. We have 2023–now.");
  });


  it("resolves Bronco years to the sixth-generation profile and keeps the Bronco Sport apart", () => {
    expect(topId("ford bronco")).toBe(BRONCO_GEN6);
    expect(topId("2023 bronco 4 door")).toBe(BRONCO_GEN6);
    expect(topId("bronco sport")).toBe(BRONCO_SPORT_2021);
    const earlier = catalog.search("1996 bronco");
    expect(earlier.hits[0]?.doc.id).toBe("model:ford/bronco");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 1996. We have 2021–now.");
  });


  it("resolves Explorer years to the 2011–2019 or 2020–present profile", () => {
    expect(topId("ford explorer")).toBe(EXPLORER_2020);
    expect(topId("2021 explorer hybrid")).toBe(EXPLORER_2020);
    expect(topId("2019 explorer")).toBe(EXPLORER_2011);
    const earlier = catalog.search("2010 explorer");
    expect(earlier.hits[0]?.doc.id).toBe("model:ford/explorer");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2010. We have 2011–2019, 2020–now.");
  });


  it("resolves Maverick years to the 2022–present profile", () => {
    expect(topId("ford maverick")).toBe(MAVERICK_2022);
    expect(topId("2025 maverick hybrid")).toBe(MAVERICK_2022);
    const earlier = catalog.search("2021 maverick");
    expect(earlier.hits[0]?.doc.id).toBe("model:ford/maverick");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2021. We have 2022–now.");
  });


  it("resolves Grand Cherokee years to the WK or the fifth generation and keeps the Cherokee apart", () => {
    expect(topId("jeep grand cherokee")).toBe(GRAND_CHEROKEE_GEN5);
    expect(topId("2023 grand cherokee 4xe")).toBe(GRAND_CHEROKEE_GEN5);
    expect(topId("jeep cherokee")).toBe("vehicle:jeep/cherokee/2014-2023-kl");
    expect(topId("2019 jeep cherokee")).toBe("vehicle:jeep/cherokee/2014-2023-kl");
    expect(topId("2020 grand cherokee")).toBe(GRAND_CHEROKEE_WK);
    const earlier = catalog.search("2010 grand cherokee");
    expect(earlier.hits.map(({ doc, yearNote }) => [doc.id, yearNote])).toEqual([
      ["model:jeep/grand-cherokee", "No page for 2010. We have 2021–now."],
      ["model:jeep/grand-cherokee-wk", "No page for 2010. We have 2011–2022."],
    ]);
  });

  it("lists both Grand Cherokees for 2021 and 2022, when Jeep sold both", () => {
    for (const query of ["2021 grand cherokee", "2022 jeep grand cherokee"]) {
      expect(catalog.search(query).hits.map(({ doc }) => doc.id)).toEqual([GRAND_CHEROKEE_GEN5, GRAND_CHEROKEE_WK]);
    }
    expect(catalog.search("2022 grand cherokee wk").hits.map(({ doc }) => doc.id)).toEqual([GRAND_CHEROKEE_WK]);
  });


  it("resolves Prius and Prius Prime years to the 2023–present profile", () => {
    expect(topId("toyota prius")).toBe(PRIUS_2023);
    expect(topId("2024 prius prime")).toBe(PRIUS_2023);
    const earlier = catalog.search("2018 prius");
    expect(earlier.hits[0]?.doc.id).toBe("model:toyota/prius");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2018. We have 2023–now.");
  });


  it("resolves Mustang Mach-E years to the 2021–present profile and keeps the Mustang apart", () => {
    expect(topId("ford mustang mach-e")).toBe(MACH_E_2021);
    expect(topId("2023 mach e")).toBe(MACH_E_2021);
    expect(topId("ford mustang")).toBe("model:ford/mustang");
  });


  it("resolves IONIQ 5 years to the 2022–present profile", () => {
    expect(topId("hyundai ioniq 5")).toBe(IONIQ5_2022);
    expect(topId("2025 ioniq 5")).toBe(IONIQ5_2022);
    const earlier = catalog.search("2021 ioniq 5");
    expect(earlier.hits[0]?.doc.id).toBe("model:hyundai/ioniq-5");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2021. We have 2022–now.");
  });


  it("resolves Palisade and Telluride years to their own 2020–2025 profiles", () => {
    expect(topId("hyundai palisade")).toBe(PALISADE_2020);
    expect(topId("2023 kia telluride")).toBe(TELLURIDE_2020);
    const later = catalog.search("2026 palisade");
    expect(later.hits[0]?.doc.id).toBe("model:hyundai/palisade");
    expect(later.hits[0]?.yearNote).toBe("No page for 2026. We have 2020–2025.");
  });


  it("resolves Tucson and Sportage years to their own profiles", () => {
    expect(topId("hyundai tucson")).toBe(TUCSON_GEN4);
    expect(topId("2024 tucson hybrid")).toBe(TUCSON_GEN4);
    expect(topId("kia sportage")).toBe(SPORTAGE_GEN5);
    const earlier = catalog.search("2022 sportage");
    expect(earlier.hits[0]?.doc.id).toBe("model:kia/sportage");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2022. We have 2023–now.");
  });


  it("resolves Silverado 1500 and Sierra 1500 years to their profiles, keeping the HD trucks apart", () => {
    expect(topId("2021 chevy silverado")).toBe(SILVERADO_2019);
    expect(topId("2024 gmc sierra 1500")).toBe(SIERRA_2019);
    expect(topId("silverado 2500")).toBe(SILVERADO_HD_2020);
    expect(topId("2022 silverado")).toBe(SILVERADO_2019);
    expect(topId("gmc sierra")).toBe(SIERRA_2019);
    // The HD profile covers 2027 and may rank first; the 1500 model still explains its gap.
    const later = catalog.search("2027 silverado");
    const silverado = later.hits.find((hit) => hit.doc.id === "model:chevrolet/silverado");
    expect(silverado?.yearNote).toBe("No page for 2027. We have 2014–2018, 2019–2026.");
    expect(later.hits.map((hit) => hit.doc.id)).not.toContain(SILVERADO_2019);
  });


  it("resolves Town & Country years to the 2011–2016 profile, apart from the Grand Caravan", () => {
    expect(topId("chrysler town and country")).toBe(TOWN_COUNTRY_GEN5);
    expect(topId("2014 town & country")).toBe(TOWN_COUNTRY_GEN5);
    expect(topId("2014 grand caravan")).toBe(GRAND_CARAVAN);
    const earlier = catalog.search("2010 town and country");
    expect(earlier.hits[0]?.doc.id).toBe("model:chrysler/town-and-country");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2010. We have 2011–2016.");
  });


  it("resolves Malibu and Malibu Hybrid years to the 2016–2025 profile and notes earlier years", () => {
    expect(topId("chevy malibu")).toBe(MALIBU_2016);
    expect(topId("malibu hybrid")).toBe(MALIBU_2016);
    expect(topId("2018 malibu hybrid")).toBe(MALIBU_2016);
    const earlier = catalog.search("2015 malibu");
    expect(earlier.hits[0]?.doc.id).toBe("model:chevrolet/malibu");
    expect(earlier.hits[0]?.yearNote).toBe("No page for 2015. We have 2016–2025.");
  });

  it("resolves Outback years to the sixth-generation profile and notes later years", () => {
    expect(topId("subaru outback")).toBe(OUTBACK_GEN6);
    expect(topId("2022 outback")).toBe(OUTBACK_GEN6);
    const later = catalog.search("2026 outback");
    expect(later.hits[0]?.doc.id).toBe("model:subaru/outback");
    expect(later.hits[0]?.yearNote).toBe("No page for 2026. We have 2020–2025.");
  });

  it("keeps the Ram 1500 Classic apart from the DT profile", () => {
    const response = catalog.search("ram 1500 classic");

    expect(response.hits[0]?.doc.id).toBe(RAM_1500_CLASSIC);
    expect(response.hits.map((hit) => hit.doc.id)).not.toContain(RAM_1500_DT);
    expect(topId("ram 1500")).toBe(RAM_1500_DT);
  });
});

describe("messy queries", () => {
  it.each([
    ["GRAND-caravan!!!", GRAND_CARAVAN],
    ["  dodge   grand caravan ", GRAND_CARAVAN],
    ["dodge grnad caravan", GRAND_CARAVAN],
    ["grandcaravan", GRAND_CARAVAN],
    ["F-150", F150_2021],
    ["f 150", F150_2021],
    ["cr-v", CRV_GEN6],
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
    expect(response.hits[0]?.yearNote).toBe("No page for 2009. We have 2011–2020.");
  });

  it("notes when a model has no profile at all", () => {
    const hit = catalog.search("2019 nissan titan").hits[0];

    expect(hit?.doc.id).toBe("model:nissan/titan");
    expect(hit?.yearNote).toBe("No page yet.");
  });

  it.each(["f150 lightning", "ford f-150 lightning", "2024 f150 lightning"])(
    "%j finds the F-150 Lightning profile rather than the gas/hybrid F-150",
    (query) => {
      const response = catalog.search(query);

      expect(response.hits[0]?.doc.id).toBe(F150_LIGHTNING_2022);
      expect(response.hits.map((hit) => hit.doc.id)).not.toContain(F150_2021);
      expect(response.hasProfileMatch).toBe(true);
    },
  );

  it("explains a year no generation covers, listing every range there is", () => {
    const hit = catalog.search("2012 f150").hits[0];

    expect(hit?.doc.id).toBe("model:ford/f-150");
    expect(hit?.yearNote).toBe("No page for 2012. We have 2015–2020, 2021–now.");
  });

  it.each([
    ["2015 f150", F150_2015],
    ["2020 ford f-150", F150_2015],
    ["2021 f150", F150_2021],
    ["2023 ford f-150", F150_2021],
  ])("%j picks the generation that covers the year", (query, id) => {
    const vehicles = catalog.search(query).hits.filter((hit) => hit.doc.keys.split(" ").includes("fordf150") && hit.doc.kind === "vehicle");

    expect(vehicles.map((hit) => hit.doc.id)).toEqual([id]);
  });

  it.each(["f150", "ford f-150", "ford", "f150 xlt"])("%j lists the newest generation of a model first", (query) => {
    const found = catalog.search(query, Number.MAX_SAFE_INTEGER).hits.map((hit) => hit.doc.id);

    expect(found).toContain(F150_2015);
    expect(found.indexOf(F150_2021)).toBeLessThan(found.indexOf(F150_2015));
  });

  it("reports no profile match for a model without profiles", () => {
    expect(catalog.search("subaru legacy").hits[0]?.doc.id).toBe("model:subaru/legacy");
    expect(catalog.search("subaru legacy").hasProfileMatch).toBe(false);
  });
});
