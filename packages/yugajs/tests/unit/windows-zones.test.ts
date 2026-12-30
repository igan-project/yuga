// cspell:ignore VALARM VEVENT PRODID MIMEDIR TZOFFSETFROM TZOFFSETTO WKST
import { describe, expect, it } from "vitest";
import cldr from "cldr-core/supplemental/windowsZones.json" with { type: "json" };
import { yuga as core, type yuga } from "@/index.js";
import { format } from "@/addons/format/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import windows from "@/zones/windows.js";

const factory = core.with(recurrence, format);

const event = (...lines: string[]) =>
  [
    "BEGIN:VCALENDAR",
    "PRODID:-//Microsoft Corporation//Outlook 16.0 MIMEDIR//EN",
    "VERSION:2.0",
    "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE",
    "TZID:Pacific Standard Time",
    "BEGIN:STANDARD",
    "DTSTART:16011104T020000",
    "RRULE:FREQ=YEARLY;BYDAY=1SU;BYMONTH=11",
    "TZOFFSETFROM:-0700",
    "TZOFFSETTO:-0800",
    "END:STANDARD",
    "BEGIN:DAYLIGHT",
    "DTSTART:16010311T020000",
    "RRULE:FREQ=YEARLY;BYDAY=2SU;BYMONTH=3",
    "TZOFFSETFROM:-0800",
    "TZOFFSETTO:-0700",
    "END:DAYLIGHT",
    "END:VTIMEZONE",
    ...lines,
    "END:VCALENDAR",
  ].join("\r\n");

const read = (text: string, strict?: boolean) => factory.recurrence(text, undefined, strict);
const why = (rule: ReturnType<typeof read>) => (<yuga.Recurrence.Invalid>rule).reason ?? null;
const zoneOf = (tzid: string) =>
  read(`DTSTART;TZID=${tzid}:20240515T100000\nRRULE:FREQ=DAILY`).or(null)?.timeZoneId;
const whyZone = (tzid: string) =>
  why(read(`DTSTART;TZID=${tzid}:20240515T100000\nRRULE:FREQ=DAILY`));

const uid = "UID:040000008200E00074C5B7101A82E00800000000B0A1C2D3E4F5DA01000000000000000010000000";

// NOTE: A weekly meeting across the spring change, with one date removed, one added and one moved.
const meeting = event(
  "BEGIN:VEVENT",
  uid,
  'DTSTART;TZID="Pacific Standard Time":20240304T100000',
  'DTEND;TZID="Pacific Standard Time":20240304T103000',
  "RRULE:FREQ=WEEKLY;COUNT=4;BYDAY=MO;WKST=SU",
  "EXDATE;TZID=Pacific Standard Time:20240311T100000",
  "RDATE;TZID=eastern standard time:20240401T100000",
  "SUMMARY;LANGUAGE=en-us:Weekly sync",
  "BEGIN:VALARM",
  "TRIGGER:-PT15M",
  "ACTION:DISPLAY",
  "END:VALARM",
  "END:VEVENT",
  "BEGIN:VEVENT",
  uid,
  'RECURRENCE-ID;TZID="Pacific Standard Time":20240318T100000',
  'DTSTART;TZID="W. Europe Standard Time":20240318T190000',
  'DTEND;TZID="W. Europe Standard Time":20240318T200000',
  "SUMMARY;LANGUAGE=en-us:Weekly sync",
  "END:VEVENT"
);

const at = (local: string, zone: string) =>
  Temporal.PlainDateTime.from(local).toZonedDateTime(zone).epochMilliseconds;

// NOTE: Before anything is defined, the names of a `define` are for every factory of the file.
const reasonWithout = why(read(meeting));

factory.define({ zones: windows });

describe("yugajs/zones/windows", () => {
  it("should leave a rule with a Windows name invalid without it", () => {
    expect(reasonWithout).toBe("unknown-zone");
  });

  it("should read every property of an Outlook event", () => {
    const rule = read(meeting);

    expect(why(rule)).toBeNull();
    expect(rule.or(null)?.timeZoneId).toBe("America/Los_Angeles");
    expect(
      rule
        .or(null)
        ?.all()
        .map((date) => date.valueOf())
    ).toEqual([
      at("2024-03-04T10:00", "America/Los_Angeles"),
      at("2024-03-18T19:00", "Europe/Berlin"),
      at("2024-03-25T10:00", "America/Los_Angeles"),
      at("2024-04-01T10:00", "America/New_York"),
    ]);
  });

  it("should write the IANA name", () => {
    const text = read(meeting).toString();

    expect(text).toContain("DTSTART;TZID=America/Los_Angeles:20240304T100000");
    expect(text).not.toContain("Standard Time");
    expect(why(read(text))).toBeNull();
  });

  it.each(["PACIFIC STANDARD TIME", "pacific standard time", '"Pacific Standard Time"'])(
    "should read %s",
    (tzid) => {
      expect(zoneOf(tzid)).toBe("America/Los_Angeles");
    }
  );

  it("should read a name with spaces in a strict rule", () => {
    const text = 'DTSTART;TZID="Pacific Standard Time":20240515T100000\r\nRRULE:FREQ=DAILY';
    const spaced = "DTSTART;TZID=Europe/Paris:20240515T100000 \r\nRRULE:FREQ=DAILY";

    expect(why(read(text, true))).toBeNull();
    expect(why(read(spaced.replace(" \r", "\r"), true))).toBeNull();
    expect(why(read(spaced.replace("FREQ=DAILY", "FREQ=DAILY;COUNT= 2"), true))).toBe("unreadable");
  });

  it.each([
    "(UTC-08:00) Pacific Time (US & Canada)",
    "Customized Time Zone",
    "Pacific Standard Time ",
    "toString",
    "__proto__",
  ])("should not know %j", (tzid) => {
    expect(whyZone(`"${tzid}"`)).toBe("unknown-zone");
  });

  it("should take an app's own names, colons in quotes included", () => {
    factory.define({ zones: { "(GMT+01:00) Head Office": "Europe/Paris", Depot: "+03:00" } });

    expect(zoneOf('"(GMT+01:00) Head Office"')).toBe("Europe/Paris");
    expect(zoneOf("depot")).toBe("+03:00");
  });

  it("should read a quoted name with several colons and semicolons", () => {
    factory.define({ zones: { "a:b:c": "Europe/Paris", "A, B; C": "Asia/Tokyo" } });

    expect(zoneOf('"a:b:c"')).toBe("Europe/Paris");
    expect(zoneOf('"A, B; C"')).toBe("Asia/Tokyo");
    expect(zoneOf('"A, B; C";X="d;e:f","g:h"')).toBe("Asia/Tokyo");
  });

  it.each(['X="a', 'X="', 'X=a"b', 'X="a;Y=b'])(
    "should read past a quote that isn't closed (%s)",
    (param) => {
      for (const strict of [false, true])
        expect(
          why(read(`DTSTART;${param}:20240515T100000\r\nRRULE:FREQ=DAILY;COUNT=3`, strict))
        ).toBeNull();
    }
  );

  it("should keep the zone of a name that is one", () => {
    factory.define({ zones: { "Europe/Paris": "Asia/Tokyo" } });

    expect(zoneOf("Europe/Paris")).toBe("Europe/Paris");
    expect(zoneOf("europe/paris")).toBe("Europe/Paris");
  });

  it("should have CLDR's zone of every name, each one a zone of the engine", () => {
    const { mapTimezones } = cldr.supplemental.windowsZones;

    expect(windows).toEqual(
      Object.fromEntries(
        mapTimezones
          .filter(({ mapZone }) => mapZone["_territory"] === "001")
          .map(({ mapZone }) => [mapZone["_other"], mapZone["_type"]])
      )
    );

    for (const zone of Object.values(windows))
      expect(() => new Temporal.ZonedDateTime(0n, zone)).not.toThrow();
  });
});
