import type { BaselineId } from "@/schemas/enums";

/** App routes (trailing slash, as exported). next/link adds the basePath. */

export function vehicleHref(profileId: string): string {
  return `/vehicles/${profileId}/`;
}

export function baselineHref(id: BaselineId): string {
  return `/baselines/${id}/`;
}

export const ABOUT_HREF = "/about/";

/** For plain URLs outside next/link (service worker, manifest). */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
