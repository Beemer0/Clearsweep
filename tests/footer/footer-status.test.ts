import { describe, expect, it } from "vitest";
import { OFFLINE_MESSAGES, localDate, offlineStatus, printedLine } from "@/lib/footer-status";

describe("localDate", () => {
  it("formats the local calendar date as YYYY-MM-DD, zero-padded", () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(localDate(new Date(2026, 11, 31, 0, 0))).toBe("2026-12-31");
  });
});

describe("printedLine", () => {
  it("reads Printed <date> · <url>", () => {
    expect(printedLine(new Date(2026, 6, 4), "https://example.com/vehicles/example-make/example-model/2020-present-gen1/#zone-dash_console")).toBe(
      "Printed 2026-07-04 · https://example.com/vehicles/example-make/example-model/2020-present-gen1/#zone-dash_console",
    );
  });
});

describe("offlineStatus", () => {
  const state = { online: true, controlled: false, installing: false, active: false };

  it("says offline and whether the saved copy is in use", () => {
    expect(offlineStatus({ ...state, online: false, controlled: true, active: true })).toBe(OFFLINE_MESSAGES.offlineSaved);
    expect(offlineStatus({ ...state, online: false })).toBe(OFFLINE_MESSAGES.offline);
    expect(OFFLINE_MESSAGES.offlineSaved).toBe("Offline — using saved copy.");
    expect(OFFLINE_MESSAGES.offline).toBe("Offline.");
  });

  it("says the copy is being saved while the first worker installs", () => {
    expect(offlineStatus({ ...state, installing: true })).toBe("Saving offline copy…");
  });

  it("says available offline once a worker is active or controls the page, even while an update installs", () => {
    expect(offlineStatus({ ...state, active: true })).toBe("Available offline.");
    expect(offlineStatus({ ...state, controlled: true })).toBe("Available offline.");
    expect(offlineStatus({ ...state, active: true, controlled: true, installing: true })).toBe("Available offline.");
  });

  it("says nothing online without a worker: no offline copy, nothing to report", () => {
    expect(offlineStatus(state)).toBeNull();
  });
});
