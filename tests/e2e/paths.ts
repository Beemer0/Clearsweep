/** Pages of the committed content that the end-to-end tests visit. */
/** A profile whose areas all have pins: the short page with a numbered schematic. */
export const PINNED_PROFILE_PATH = "/vehicles/ford/maverick/2022-present-my2022/";
export const PROFILE_PATH = "/vehicles/dodge/grand-caravan/2011-2020-gen5/";
export const PROFILE_HEADING = "Dodge Grand Caravan 2011–2020";
export const HOME_HEADING = "Vehicle void & inspection reference";

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Matches a URL ending in `path`, whatever the origin. */
export const endsWith = (path: string) => new RegExp(`${escapeRegExp(path)}$`);
