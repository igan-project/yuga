// cspell:ignore unstub
import { format } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { yuga as base } from "@/index.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSystemZone } from "./helpers.js";
import { valid } from "../shared/valid.js";

// NOTE: Node.js only, excluded from the browser project (see `vitest.config.ts`).

/**
 * Node.js's `util.inspect` (what `console.log` prints), typed here since the project doesn't load
 * Node.js's types.
 */
const { inspect } = (
  globalThis as typeof globalThis & {
    process: { getBuiltinModule(id: "node:util"): { inspect<Value>(value: Value): string } };
  }
).process.getBuiltinModule("node:util");

const yuga = valid(base.with(format, locales));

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

// NOTE: Development only: the hooks are left out when `NODE_ENV` is `"production"`, a bundler replaces
// it in an app and the production builds drop them (see `tests/bundle/size.test.ts`).
describe("Inspect in production", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("should print the raw object, not the readable form, of every class that has a hook", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.resetModules();

    const { yuga: fresh } = await import("@/index.js");
    const { duration } = await import("@/addons/duration/index.js");
    const { interval } = await import("@/addons/interval/index.js");
    const { recurrence } = await import("@/addons/recurrence/index.js");
    const full = valid(fresh.with(duration, interval, recurrence));
    const values = [
      full("2024-05-15 10:20", { utc: true }),
      full.duration({ hours: 1 }),
      full.interval("2024-05-15T10:20Z/2024-05-16T10:20Z"),
      full.recurrence("FREQ=DAILY"),
    ];

    for (const value of values)
      expect(inspect(value)).not.toMatch(/^(Yuga|Duration|Interval|Recurrence)</);
  });

  it("should print them readably in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.resetModules();

    const { yuga: fresh } = await import("@/index.js");
    const { duration } = await import("@/addons/duration/index.js");
    const { interval } = await import("@/addons/interval/index.js");
    const { recurrence } = await import("@/addons/recurrence/index.js");
    const full = valid(fresh.with(duration, interval, recurrence));

    expect(inspect(full("2024-05-15 10:20", { utc: true }))).toMatch(/^Yuga</);
    expect(inspect(full.duration({ hours: 1 }))).toMatch(/^Duration</);
    expect(inspect(full.interval("2024-05-15T10:20Z/2024-05-16T10:20Z"))).toMatch(/^Interval</);
    expect(inspect(full.recurrence("FREQ=DAILY"))).toMatch(/^Recurrence</);
  });
});

describe("Inspect of a date with nanoseconds", () => {
  it("should print the digits it has", () => {
    expect(inspect(yuga.utc("2024-05-15T10:20:30.040000500Z"))).toBe(
      "Yuga<2024-05-15T10:20:30.0400005+00:00 UTC>"
    );
  });
});
