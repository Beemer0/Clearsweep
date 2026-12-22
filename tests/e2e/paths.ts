/** Pages of the committed content that the end-to-end tests visit. */

/** A body-type guide: the sidebar with the filters open on laptops, and every card in full. */
export const GUIDE_PATH = "/baselines/minivan/";
/** A profile with several powertrains, so it has the powertrain choice and a high-voltage band. */
export const PINNED_PROFILE_PATH = "/vehicles/ford/maverick/2022-present-my2022/";
export const PROFILE_PATH = "/vehicles/dodge/grand-caravan/2011-2020-gen5/";
/** The profile with the most pins of each body type: the fullest schematics. */
export const FULLEST_PROFILE_PATHS = [
  "/vehicles/tesla/model-3/2017-2023-gen1/",
  "/vehicles/honda/cr-v/2023-2027-gen6/",
  "/vehicles/ram/2500/2019-present-my2019/",
  "/vehicles/chrysler/pacifica/2017-present-gen2/",
  "/vehicles/ram/promaster/2014-present-gen1/",
] as const;
export const PROFILE_HEADING = "Dodge Grand Caravan 2011–2020";
export const HOME_HEADING = "Vehicle void & inspection reference";

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Matches a URL ending in `path`, whatever the origin. */
export const endsWith = (path: string) => new RegExp(`${escapeRegExp(path)}$`);
