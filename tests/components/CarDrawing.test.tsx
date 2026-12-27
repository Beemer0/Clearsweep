// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CarIcon } from "@/components/CarDrawing";
import { loadGuideFiles } from "@/lib/baseline-voids";
import { BASELINE_IDS, OVERLAY_BASELINE_ID, type BaselineId } from "@/schemas/enums";
import "../support/dom";

/** The body the guide page of this baseline draws, from its content file. */
async function guideSilhouette(id: BaselineId): Promise<string> {
  if (id === OVERLAY_BASELINE_ID) return (await loadGuideFiles("sedan")).overlay.silhouette;
  return (await loadGuideFiles(id)).guide.silhouette;
}

const renderIcon = (type: BaselineId) => render(<CarIcon type={type} className="" />).container;

describe("CarIcon", () => {
  it.each(BASELINE_IDS)("draws the same body as the %s guide page", async (id) => {
    const icon = renderIcon(id);

    expect(icon.querySelector("use")).toHaveAttribute("href", `#car-${await guideSilhouette(id)}`);
  });

  it("puts the lightning bolt on the hybrid and EV icon only", () => {
    const withBolt = BASELINE_IDS.filter((id) => renderIcon(id).querySelector(".car-bolt") !== null);

    expect(withBolt).toEqual([OVERLAY_BASELINE_ID]);
  });
});
