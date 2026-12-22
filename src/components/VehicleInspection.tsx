"use client";

import { use } from "react";
import { loadGuideFiles } from "@/lib/baseline-voids";
import { PinnedInspectionView, type VehicleViewProps } from "./PinnedInspectionView";

/** A vehicle page's view, once the guide of its body type has loaded. */
export function VehicleInspection(props: VehicleViewProps) {
  return <PinnedInspectionView {...props} guideFiles={use(loadGuideFiles(props.bodyType))} />;
}
