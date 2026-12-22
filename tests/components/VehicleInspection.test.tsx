// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VehicleInspection } from "@/components/VehicleInspection";
import { loadUntilThere } from "@/lib/baseline-voids";
import { ZONE_LABELS } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import { makeVoid } from "../support/factories";
import "../support/dom";

/** The step between a vehicle page and its view: loading the guide of the vehicle's body type. */

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("VehicleInspection", () => {
  it("shows the model's areas with the guide cards of its body type", async () => {
    const modelVoids = [{ ...makeVoid({ id: "glove-box", zone: "dash_console" }), origin: "vehicle", originName: "Example Make Example Model" } as ResolvedVoid];
    await act(async () => {
      render(<VehicleInspection bodyType="sedan" highVoltage={false} modelVoids={modelVoids} zoneLabels={ZONE_LABELS} zoneOverviews={ZONE_LABELS} powertrains={["ICE"]} />);
    });

    expect(await screen.findByRole("heading", { level: 2, name: /^General guidance: Sedan/ })).toBeInTheDocument();
    expect(document.getElementById("glove-box")).not.toBeNull();
    expect(document.getElementById("sedan-exhaust-system")).not.toBeNull();
  });
});

describe("loadUntilThere", () => {
  const failsOnce = () => vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error("no connection")).mockResolvedValue("guide");

  it("tries again after a failed load in the browser, so the static page is never replaced by an error", async () => {
    vi.useFakeTimers();
    const load = failsOnce();
    const result = loadUntilThere(load);

    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);

    await expect(result).resolves.toBe("guide");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("fails at once in the build, where a missing file is a mistake", async () => {
    vi.stubGlobal("window", undefined);
    const load = failsOnce();

    await expect(loadUntilThere(load)).rejects.toThrow("no connection");
    expect(load).toHaveBeenCalledTimes(1);
  });
});
