import { describe, expect, it } from "vitest";
import { nightlyNows, parseNight, transitionsAround, zones } from "./vitest.nightly.js";

const night = Temporal.PlainDate.from("2026-12-14");
const at = (text: string) => Temporal.Instant.from(text);
const nows = (zone: string) =>
  Object.fromEntries(
    nightlyNows(zone, night).map(({ name, instant }) => [
      name,
      at(instant).toZonedDateTimeISO(zone).toString(),
    ])
  );
const change = (transition: Temporal.ZonedDateTime | null) =>
  transition &&
  (transition.offsetNanoseconds - transition.subtract({ nanoseconds: 1 }).offsetNanoseconds) / 6e10;

describe("parseNight", () => {
  it("should read an existing YYYY-MM-DD date", () => {
    expect(parseNight("2028-02-29")?.toString()).toBe("2028-02-29");
  });

  it("should return null for anything else", () => {
    for (const text of ["2026-02-30", "2027-02-29", "2026-1-01", "20261214", "tomorrow", ""])
      expect(parseNight(text)).toBeNull();
  });
});

describe("transitionsAround", () => {
  it("should find the spring forward at midnight in Santiago, the start of its day", () => {
    const { forward, back } = transitionsAround("America/Santiago", at("2026-06-01T00:00Z"));

    expect(forward?.toString()).toBe("2026-09-06T01:00:00-03:00[America/Santiago]");
    expect(forward?.equals(forward.startOfDay())).toBe(true);
    expect(back?.toString()).toBe("2026-04-04T23:00:00-04:00[America/Santiago]");
  });

  it("should follow the offset in Dublin, whose DST is negative (in winter)", () => {
    const { forward, back } = transitionsAround("Europe/Dublin", at("2026-12-14T00:00Z"));

    expect(forward?.toString()).toBe("2027-03-28T02:00:00+01:00[Europe/Dublin]");
    expect(back?.toString()).toBe("2026-10-25T01:00:00+00:00[Europe/Dublin]");
  });

  it("should find Troll's 2-hour change and Lord Howe's 30-minute one", () => {
    const troll = transitionsAround("Antarctica/Troll", at("2026-12-14T00:00Z"));
    const lordHowe = transitionsAround("Australia/Lord_Howe", at("2026-12-14T00:00Z"));

    expect([change(troll.forward), change(troll.back)]).toEqual([120, -120]);
    expect([change(lordHowe.forward), change(lordHowe.back)]).toEqual([30, -30]);
  });

  it("should find none in a time zone without transitions", () => {
    for (const zone of ["UTC", "Asia/Kolkata", "Pacific/Kiritimati", "Pacific/Pago_Pago"])
      expect(transitionsAround(zone, at("2026-12-14T00:00Z"))).toEqual({
        forward: null,
        back: null,
      });
  });
});

describe("nightlyNows", () => {
  it("should give New York 7 days, the year's end, the leap day and both transitions", () => {
    expect(nows("America/New_York")).toEqual({
      "day-2026-12-14": "2026-12-14T01:54:00-05:00[America/New_York]",
      "day-2026-12-15": "2026-12-15T01:54:00-05:00[America/New_York]",
      "day-2026-12-16": "2026-12-16T01:54:00-05:00[America/New_York]",
      "day-2026-12-17": "2026-12-17T01:54:00-05:00[America/New_York]",
      "day-2026-12-18": "2026-12-18T01:54:00-05:00[America/New_York]",
      "day-2026-12-19": "2026-12-19T01:54:00-05:00[America/New_York]",
      "day-2026-12-20": "2026-12-20T01:54:00-05:00[America/New_York]",
      "year-end-2026-12-31": "2026-12-31T23:59:59.999-05:00[America/New_York]",
      "leap-day-2028-02-29": "2028-02-29T12:00:00-05:00[America/New_York]",
      "forward-2027-03-14": "2027-03-14T03:01:00-04:00[America/New_York]",
      "back-2026-11-01": "2026-11-01T01:30:00-05:00[America/New_York]",
    });
  });

  it("should take the start of the day after Santiago's midnight gap", () => {
    expect(nows("America/Santiago")["forward-2026-09-06"]).toBe(
      "2026-09-06T01:00:00-03:00[America/Santiago]"
    );
  });

  it("should be inside the repeated hour of a fall back, on its second pass", () => {
    for (const zone of Object.keys(zones)) {
      const back = nightlyNows(zone, night).find(({ name }) => name.startsWith("back-"));

      if (!back) continue;

      const now = at(back.instant).toZonedDateTimeISO(zone);
      const local = now.toPlainDateTime();
      const earlier = local.toZonedDateTime(zone, { disambiguation: "earlier" });
      const later = local.toZonedDateTime(zone, { disambiguation: "later" });

      expect({ zone, repeated: !earlier.equals(later), second: later.equals(now) }).toEqual({
        zone,
        repeated: true,
        second: true,
      });
    }
  });

  it("should skip the transitions in a time zone without any", () => {
    expect(Object.keys(nows("Asia/Kolkata"))).toEqual([
      "day-2026-12-14",
      "year-end-2026-12-31",
      "leap-day-2028-02-29",
    ]);
  });

  it("should take February 29 of the night's year when it has one", () => {
    expect(
      nightlyNows("UTC", Temporal.PlainDate.from("2028-12-01")).map(({ name }) => name)
    ).toContain("leap-day-2028-02-29");
  });
});
