import { format } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { yuga as base } from "@/index.js";
import { describe, expect, it } from "vitest";
import { useSystemZone } from "./helpers.js";

// NOTE: Node.js only, excluded from the browser project (see `vitest.config.ts`).

/**
 * Node.js's `util.inspect` (what `console.log` prints), typed here since the project doesn't load
 * Node.js's types.
 */
const { inspect } = (
  globalThis as unknown as {
    process: { getBuiltinModule(id: "node:util"): { inspect(value: unknown): string } };
  }
).process.getBuiltinModule("node:util");

const yuga = base.with(format, locales);

// NOTE: The instances without a time zone of their own print the system's, set to New York.
describe("Inspect", () => {
  it.each([
    [() => yuga("2024-05-15 10:20:30.040"), "Yuga<2024-05-15T10:20:30.040-04:00 America/New_York>"],
    [() => yuga("2024-01-15 10:20"), "Yuga<2024-01-15T10:20:00.000-05:00 America/New_York>"],
    [() => yuga("2024-05-15 10:20", { utc: true }), "Yuga<2024-05-15T10:20:00.000+00:00 UTC>"],
    [
      () => yuga.tz("2024-05-15 10:20", "Asia/Kathmandu"),
      "Yuga<2024-05-15T10:20:00.000+05:45 Asia/Kathmandu>",
    ],
    [
      () => yuga.tz("2024-05-15 10:20", "Pacific/Chatham"),
      "Yuga<2024-05-15T10:20:00.000+12:45 Pacific/Chatham>",
    ],
    [
      () => yuga.tz("2024-05-15 10:20", "America/St_Johns"),
      "Yuga<2024-05-15T10:20:00.000-02:30 America/St_Johns>",
    ],
    [() => yuga.tz("2024-05-15 10:20", "+05:30"), "Yuga<2024-05-15T10:20:00.000+05:30 +05:30>"],
    [() => yuga("0050-01-01", { utc: true }), "Yuga<0050-01-01T00:00:00.000+00:00 UTC>"],
    [() => yuga(null), "Yuga<Invalid Date America/New_York>"],
    [() => yuga.tz(null, "Europe/Berlin"), "Yuga<Invalid Date Europe/Berlin>"],
  ])("should inspect %s as %s", (create, expected) => {
    useSystemZone("America/New_York");

    expect(inspect(create())).toBe(expected);
  });

  it("should inspect in English whatever the locale", () => {
    useSystemZone("America/New_York");

    expect(inspect(yuga("2024-05-15 10:20").locale("ar"))).toBe(
      "Yuga<2024-05-15T10:20:00.000-04:00 America/New_York>"
    );
  });

  it("should inspect nested instances", () => {
    useSystemZone("America/New_York");

    expect(inspect({ at: yuga("2024-05-15 10:20", { utc: true }) })).toBe(
      "{ at: Yuga<2024-05-15T10:20:00.000+00:00 UTC> }"
    );
    expect(inspect([yuga(null)])).toBe("[ Yuga<Invalid Date America/New_York> ]");
  });
});
