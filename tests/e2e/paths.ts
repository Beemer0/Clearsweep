import { expect, type Page } from "@playwright/test";

/** Pages of the committed content that the end-to-end tests visit. */

export const GUIDE_PATH = "/baselines/minivan/";
/** A vehicle with two powertrains, a spot only one of them has, and spots on an unstated side. */
export const VEHICLE_PATH = "/vehicles/ford/maverick/2022-present-my2022/";
export const VEHICLE_HEADING = "Ford Maverick 2022–now";
export const PLATFORM_VEHICLE_PATH = "/vehicles/dodge/grand-caravan/2011-2020-gen5/";
export const PLATFORM_VEHICLE_HEADING = "Dodge Grand Caravan 2011–2020";
/** One model's two generations: each page links to the other. */
export const NEWER_GENERATION_PATH = "/vehicles/honda/cr-v/2023-2027-gen6/";
export const OLDER_GENERATION_PATH = "/vehicles/honda/cr-v/2017-2022-gen5/";
/** A page that moved: its old address leads to the new one. */
export const MOVED_FROM_PATH = "/vehicles/jeep/grand-cherokee/2011-2020-wk/";
export const MOVED_TO_PATH = "/vehicles/jeep/grand-cherokee-wk/2011-2022-wk/";
export const MOVED_HEADING = "Jeep Grand Cherokee WK 2011–2022";
/** The vehicle with the most spots of each body type: the fullest drawings. */
export const FULLEST_VEHICLE_PATHS = [
  "/vehicles/lexus/es/2019-2025-gen7/",
  "/vehicles/toyota/highlander/2014-2019-gen3/",
  "/vehicles/rivian/r1t/2025-present-my2025/",
  "/vehicles/chrysler/pacifica/2017-present-gen2/",
  "/vehicles/ram/promaster/2014-present-gen1/",
] as const;
export const PICKUP_GUIDE_HEADING = "Pickup Typical layout";
export const HOME_HEADING = "Find a vehicle";
export const ABOUT_HEADING = "About ClearSweep";

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Matches a URL ending in `path`, whatever the origin. */
export const endsWith = (path: string) => new RegExp(`${escapeRegExp(path)}$`);

/** The page's title as a reader gets it: without the parts only paper has. */
export const expectHeading = (page: Page, name: string) => expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
