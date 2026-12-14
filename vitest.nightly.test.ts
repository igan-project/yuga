import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { nightlyNows, parseNight, transitionsAround, zones } from "./vitest.nightly.js";
import { timeZone } from "./vitest.unit.js";

const night = Temporal.PlainDate.from("2026-12-14");
const around = night.toZonedDateTime("UTC").toInstant();
const names = Object.keys(zones);
const year = 366 * 24 * 3_600_000;
/**
 * The night's "now"s of a time zone, by kind (the name without its date).
 */
const zoned = (zone: string) => {
  const nows = nightlyNows(zone, night).map(({ name, instant }) => ({
    kind: name.slice(0, -"-YYYY-MM-DD".length),
    now: Temporal.Instant.from(instant).toZonedDateTimeISO(zone),
  }));

  return {
    kinds: nows.map(({ kind }) => kind),
    get: (kind: string) => nows.find((now) => now.kind === kind)?.now,
  };
};
/**
 * How much the offset changes at a transition, in minutes.
 */
const change = (transition: Temporal.ZonedDateTime) =>
  (transition.offsetNanoseconds - transition.subtract({ nanoseconds: 1 }).offsetNanoseconds) / 6e10;
/**
 * Whether the time zone changes its offset within a year of the night, either way.
 */
const hasTransitions = (zone: string) => {
  const start = around.toZonedDateTimeISO(zone);

  const directions: ReadonlyArray<"previous" | "next"> = ["previous", "next"];

  return directions.some((direction) => {
    const transition = start.getTimeZoneTransition(direction);

    return (
      !!transition && Math.abs(transition.epochMilliseconds - around.epochMilliseconds) <= year
    );
  });
};

describe("parseNight", () => {
  it("should read an existing YYYY-MM-DD date", () => {
    expect(parseNight("2028-02-29")?.toString()).toBe("2028-02-29");
  });

  it("should return null for anything else", () => {
    for (const text of ["2026-02-30", "2027-02-29", "2026-1-01", "20261214", "tomorrow", ""])
      expect(parseNight(text)).toBeNull();
  });
});

describe("zones", () => {
  it("should be the matrix of `.circleci/nightly.yml`, in the same order", () => {
    const config = readFileSync(new URL(".circleci/nightly.yml", import.meta.url), "utf8");
    // NOTE: The items indented as the first one, the job list's next item is not.
    const matrix = /^ +zone:\n( +)- .+\n(?:\1- .+\n)*/m.exec(config)?.[0] ?? "";

    expect([...matrix.matchAll(/^ +- (.+)$/gm)].map(([, zone]) => zone)).toEqual(names);
  });

  it("should have no transitions in exactly UTC, Kolkata, Kiritimati and Pago Pago", () => {
    expect(names.filter((zone) => !hasTransitions(zone))).toEqual([
      "UTC",
      "Asia/Kolkata",
      "Pacific/Kiritimati",
      "Pacific/Pago_Pago",
    ]);
  });
});

describe("nightlyNows", () => {
  it("should give every time zone the night, its year's end and its leap day", () => {
    for (const zone of names) {
      const nows = zoned(zone);

      expect({
        zone,
        days: nows.kinds.filter((kind) => kind === "day").length,
        yearEnd: nows.get("year-end")?.toPlainDateTime().toString(),
        leapDay: nows.get("leap-day")?.toPlainDateTime().toString(),
      }).toEqual({
        zone,
        days: zone === timeZone ? 7 : 1,
        yearEnd: "2026-12-31T23:59:59.999",
        leapDay: "2028-02-29T12:00:00",
      });
    }
  });

  it("should give a time zone with transitions a now just after a gap", () => {
    for (const zone of names.filter(hasTransitions)) {
      const forward = zoned(zone).get("forward");
      const gap = forward?.add({ nanoseconds: 1 }).getTimeZoneTransition("previous");

      expect({
        zone,
        grows: gap && change(gap) > 0,
        after: forward && gap && forward.since(gap).total("minutes"),
      }).toEqual({ zone, grows: true, after: forward?.equals(forward.startOfDay()) ? 0 : 1 });
    }
  });

  it("should give a time zone with transitions a now inside a repeated hour, on its second pass", () => {
    for (const zone of names.filter(hasTransitions)) {
      const back = zoned(zone).get("back");
      const local = back?.toPlainDateTime();
      const earlier = local?.toZonedDateTime(zone, { disambiguation: "earlier" });
      const later = local?.toZonedDateTime(zone, { disambiguation: "later" });

      expect({
        zone,
        repeated: !!earlier && !!later && !earlier.equals(later),
        second: !!back && !!later?.equals(back),
      }).toEqual({ zone, repeated: true, second: true });
    }
  });

  it("should give a time zone without transitions neither", () => {
    for (const zone of names.filter((name) => !hasTransitions(name)))
      expect({ zone, kinds: zoned(zone).kinds }).toEqual({
        zone,
        kinds: ["day", "year-end", "leap-day"],
      });
  });

  it("should take February 29 of the night's year when it has one", () => {
    expect(
      nightlyNows("UTC", Temporal.PlainDate.from("2028-12-01")).map(({ name }) => name)
    ).toContain("leap-day-2028-02-29");
  });
});

// NOTE: Worked examples, the zones whose transitions are each a case of their own.
describe("Worked examples", () => {
  it("Santiago's gap is at midnight: the day starts at 01:00, and the now is its start", () => {
    expect(zoned("America/Santiago").get("forward")?.toString()).toBe(
      "2026-09-06T01:00:00-03:00[America/Santiago]"
    );
  });

  it("Dublin's DST is negative, the offset still grows in March", () => {
    const { forward, back } = transitionsAround("Europe/Dublin", around);

    expect([forward?.toString(), back?.toString()]).toEqual([
      "2027-03-28T02:00:00+01:00[Europe/Dublin]",
      "2026-10-25T01:00:00+00:00[Europe/Dublin]",
    ]);
  });

  it("Troll's DST is 2 hours, Lord Howe's 30 minutes", () => {
    const troll = transitionsAround("Antarctica/Troll", around);
    const lordHowe = transitionsAround("Australia/Lord_Howe", around);

    expect(
      [troll.forward, troll.back, lordHowe.forward, lordHowe.back].map((t) => t && change(t))
    ).toEqual([120, -120, 30, -30]);
  });

  it("New York's fall back: 01:30 the second time, in EST", () => {
    expect(zoned("America/New_York").get("back")?.toString()).toBe(
      "2026-11-01T01:30:00-05:00[America/New_York]"
    );
  });
});
