"use client";

import { useMemo } from "react";
import { baselineVoidsFor } from "@/lib/baseline-voids";
import type { ResolvedVoid } from "@/lib/resolve";
import { InspectionView, type InspectionViewProps } from "./InspectionView";

interface Props extends Omit<InspectionViewProps, "voids" | "isVehiclePage"> {
  /** What the page serializes: the vehicle's own and its platform's cards. */
  readonly modelVoids: readonly ResolvedVoid[];
}

/**
 * A vehicle profile's inspection view: its model-specific cards, then the guide cards it inherits,
 * taken from the six baselines bundled once into the client (src/lib/baseline-voids.ts). Only the
 * vehicle views (this and PinnedInspectionView) import that bundle, so guide pages, which serialize
 * their own cards, do not load it.
 */
export function VehicleInspectionView({ modelVoids, bodyType, powertrains, ...rest }: Props) {
  const voids = useMemo(() => [...modelVoids, ...baselineVoidsFor(bodyType, powertrains)], [modelVoids, bodyType, powertrains]);
  return <InspectionView {...rest} bodyType={bodyType} powertrains={powertrains} voids={voids} isVehiclePage />;
}
