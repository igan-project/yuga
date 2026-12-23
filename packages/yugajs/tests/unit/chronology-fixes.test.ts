import { chronology } from "@/addons/chronology/index.js";
import { diff } from "@/addons/diff/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { yuga as base } from "@/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { describe, expect, it } from "vitest";
import { useSystemZone } from "./helpers.js";

const yuga = base.with(
  weeks,
  customParseFormat,
  chronology,
  recurrence,
  localizedFormat,
  diff,
);

const strict = (text: string) =>
  yuga(text, {
    format: "YYYY/MM/DD",
    chronology: "persian",
    strict: true,
  }).isValid();

describe("Calendar changes", () => {
  it("should read the fields again when a locale tag changes the calendar", () => {
    const persian = yuga.utc("2024-03-20").chronology("persian");

    expect(persian.year()).toBe(1403);
    // NOTE: The language alone keeps the calendar.
    expect(persian.locale("en").year()).toBe(1403);
    expect(persian.locale("en-u-ca-iso8601").year()).toBe(2024);
    expect(
      persian.locale("en-u-ca-iso8601").startOf("month").format("YYYY-MM-DD"),
    ).toBe("2024-03-01");

    const iso = yuga.utc("2024-03-20");

    expect(iso.year()).toBe(2024);
    expect(iso.locale("en-u-ca-persian").year()).toBe(1403);
  });

  it("should measure the difference in the calendar of the instance", () => {
    const persian = yuga.utc("2024-03-20").chronology("persian");

    const later = persian.add(3, "month");

    expect(persian.diff(later.format(), "month")).toBe(-3);
    expect(persian.diff(yuga.utc(later.format()), "month")).toBe(-3);
    expect(yuga.utc(later.format()).diff(persian, "month")).toBe(3);

    // NOTE: A leap year of the Hebrew calendar has 13 months: 19 years are 235 months.
    const hebrew = yuga.utc("2024-03-20").chronology("hebrew");

    expect(hebrew.diff(hebrew.add(19, "year"), "month")).toBe(-235);
    expect(hebrew.add(19, "year").diff(hebrew, "month")).toBe(235);
    expect(hebrew.add(19, "year").diff(hebrew, "quarter")).toBe(78);
  });
});

describe("Month codes", () => {
  it("should name the month in the ISO calendar, and be empty when invalid", () => {
    expect(yuga.utc("2024-03-20").monthCode()).toBe("M03");
    expect(yuga.utc("2024-03-20").chronology("hebrew").monthCode()).toBe("M06");
    expect(yuga("x").monthCode()).toBe("");
    expect(yuga("x").chronology("hebrew").monthCode()).toBe("");
  });
});

describe("Parsing", () => {
  it("should default the missing parts of a date to today in the calendar", () => {
    // NOTE: Today's year is taken in each time's own zone, which can be a different day
    // (and so a different Persian year around the new year) than in the others.
    const persianYear = (zone: string) =>
      Temporal.Instant.fromEpochMilliseconds(yuga().valueOf())
        .toZonedDateTimeISO(zone)
        .withCalendar("persian").year;

    const times = [
      {
        time: yuga("10:30", { format: "HH:mm", chronology: "persian" }),
        zone: Temporal.Now.timeZoneId(),
      },
      { time: yuga.utc("10:30", "HH:mm", "fa-u-ca-persian"), zone: "UTC" },
    ];

    times.push({
      time: yuga.chronology("persian").tz("10:30", "HH:mm", "Asia/Tehran"),
      zone: "Asia/Tehran",
    });

    for (const { time, zone } of times) {
      expect(time.year()).toBe(persianYear(zone));
      expect(time.format("HH:mm")).toBe("10:30");
    }

    expect(yuga("10:30", "HH:mm", "fa-u-ca-persian").year()).toBe(
      persianYear(Temporal.Now.timeZoneId()),
    );
    expect(yuga("10:30", "HH:mm").year()).toBe(yuga().year());
  });

  it("should parse strictly with the calendar option", () => {
    expect(strict("1403/01/01")).toBe(true);
    expect(strict("1403/13/01")).toBe(false);
  });

  it("should ignore an unknown calendar option", () => {
    const date = yuga("2024-03-20", {
      chronology: <base.Chronology>"bogus",
      utc: true,
    });

    expect([date.year(), date.chronology()]).toEqual([2024, "iso8601"]);
  });
});

describe("Format", () => {
  it("should have ISO weeks in any calendar", () => {
    const date = yuga.utc("2024-03-20");

    for (const calendar of <const>[
      "persian",
      "hebrew",
      "islamic-umalqura",
      "chinese",
    ]) {
      const other = date.chronology(calendar);

      expect([calendar, other.week(), other.format("W")]).toEqual([
        calendar,
        12,
        "12",
      ]);
      expect([calendar, other.isoWeekYear()]).toEqual([calendar, 2024]);
    }

    // NOTE: The last days of 2024 are in week 1 of 2025, and the first of 2021 in week 53 of 2020.
    expect(yuga.utc("2024-12-30").chronology("persian").isoWeekYear()).toBe(
      2025,
    );
    expect(yuga.utc("2021-01-01").chronology("hebrew").isoWeekYear()).toBe(
      2020,
    );
  });

  it("should keep the ISO week once it is cached, from a calendar and back", () => {
    // NOTE: 2024-12-30 is in ISO week 1 of 2025.
    const iso = yuga.utc("2024-12-30");

    expect(iso.week()).toBe(1);

    for (const calendar of <const>["persian", "hebrew"]) {
      const other = iso.chronology(calendar);

      expect([calendar, other.week()]).toEqual([calendar, 1]);
      expect([
        calendar,
        other.locale("en").week(),
        other.add(7, "day").week(),
      ]).toEqual([calendar, 1, 2]);
    }
  });

  it("should keep the offset and the ISO weeks in the system's time zone", () => {
    // NOTE: The system's time zone reads its offset after the fields are built.
    for (const input of [
      "2024-03-10T10:00:00",
      "2024-07-01T12:00:00",
      "2024-12-30T00:30:00",
    ]) {
      const iso = yuga(input);

      for (const calendar of <const>["persian", "hebrew"]) {
        const other = iso.chronology(calendar);

        expect([
          input,
          calendar,
          other.utcOffset(),
          other.week(),
          other.format("HH:mm Z"),
        ]).toEqual([
          input,
          calendar,
          iso.utcOffset(),
          iso.week(),
          iso.format("HH:mm Z"),
        ]);
        expect(+other.locale("en")).toBe(+iso);
      }
    }
  });

  it("should count the ISO weeks of the ISO year", () => {
    // NOTE: 2020 has 53 ISO weeks, 2021 has 52.
    expect(yuga.utc("2020-06-01").chronology("persian").isoWeeksInYear()).toBe(
      53,
    );
    expect(yuga.utc("2021-06-01").chronology("hebrew").isoWeeksInYear()).toBe(
      52,
    );
  });

  it("should format the default template in the ISO calendar", () => {
    const date = yuga.utc("2024-03-20T10:20:30").chronology("persian");

    expect(date.format()).toBe("2024-03-20T10:20:30Z");
    expect(+yuga(date.format())).toBe(+date);
    expect(
      yuga
        .tz("2024-03-20T10:20:30", "Asia/Tehran")
        .chronology("persian")
        .format(),
    ).toBe("2024-03-20T10:20:30+03:30");
    expect(date.format("YYYY-MM-DD")).toBe("1403-01-01");
    expect(yuga.utc("2024-03-20T10:20:30").format()).toBe(
      "2024-03-20T10:20:30Z",
    );
  });
});

describe("Recurrence", () => {
  it("should recur in the ISO calendar with a calendar set", () => {
    const persian = yuga.chronology("persian");
    const rule = persian.recurrence(
      { frequency: "daily", count: 3 },
      persian.utc("2024-03-20T10:00:00"),
    );

    expect(rule.all().map((date) => date.toISOString())).toEqual([
      "2024-03-20T10:00:00.000Z",
      "2024-03-21T10:00:00.000Z",
      "2024-03-22T10:00:00.000Z",
    ]);
    expect(rule.toString()).toContain("DTSTART:20240320T100000");
    expect(rule.next("2024-03-20T11:00:00Z")?.toISOString()).toBe(
      "2024-03-21T10:00:00.000Z",
    );
    expect(rule.previous("2024-03-22T00:00:00Z")?.toISOString()).toBe(
      "2024-03-21T10:00:00.000Z",
    );

    const monthly = persian.recurrence({
      frequency: "monthly",
      count: 3,
      start: yuga.utc("2024-01-31T10:00:00").chronology("hebrew"),
    });

    expect(monthly.all().map((date) => date.toISOString())).toEqual([
      "2024-01-31T10:00:00.000Z",
      "2024-03-31T10:00:00.000Z",
      "2024-05-31T10:00:00.000Z",
    ]);
    expect(
      yuga
        .recurrence("DTSTART:20240320T100000Z\nRRULE:FREQ=DAILY;COUNT=2")
        .all(),
    ).toHaveLength(2);
  });
});

describe("Preferred offset", () => {
  // NOTE: The second 01:30 of the 2024 fall back in New York, the system's time zone of these tests
  // (an instance without a zone is in the system's).
  const second = "2024-11-03T06:30:00Z";

  it.each([
    ["a time zone", { zone: "America/New_York" }],
    ["the system's time zone", {}],
  ])("should keep the offset of a repeated hour in %s", (_, config) => {
    useSystemZone("America/New_York");

    const persian = yuga(second, { ...config, chronology: "persian" });
    const iso = yuga(second, config);

    expect(persian.set("hour", 1.5).toISOString()).toBe(
      "2024-11-03T06:30:00.000Z",
    );
    expect(persian.set("minute", 0.5).toISOString()).toBe(
      "2024-11-03T06:00:00.000Z",
    );
    expect(persian.set("hour", 1.5).valueOf()).toBe(
      iso.set("hour", 1.5).valueOf(),
    );
    expect(persian.set("minute", 0.5).valueOf()).toBe(
      iso.set("minute", 0.5).valueOf(),
    );
  });

  it.each([
    ["a time zone", { zone: "America/New_York" }],
    ["the system's time zone", {}],
  ])("should keep it setting the year and month in %s", (_, config) => {
    useSystemZone("America/New_York");

    const persian = yuga(second, { ...config, chronology: "persian" });

    // NOTE: The 13th of the 8th month of 1397 is 2018-11-04, the second 01:30 of that fall back too.
    expect(persian.set("year", 1397).toISOString()).toBe(
      "2018-11-04T06:30:00.000Z",
    );
    expect(persian.set("year", 1403.5).toISOString()).toBe(
      second.replace(":00Z", ":00.000Z"),
    );
    expect(persian.set("month", 7.5).toISOString()).toBe(
      "2024-11-03T06:30:00.000Z",
    );
  });
});

describe("Format tokens", () => {
  it("should keep a token added for dates only, and read other templates literally", () => {
    const date = yuga.utc("2024-05-15");

    yuga.$.formatToken("XYZ", () => "in date", true);
    yuga.$.formatToken("OTHER", () => "other");

    expect(date.format("OTHER")).toBe("other");
    expect(date.format("D XYZ")).toBe("15 in date");
    expect(date.format("YYYY XYZ")).toBe("2024 in date");
    expect(yuga.$.formatToken("constructor", () => "a")).toBeNull();
    expect(yuga.$.formatToken("toString", () => "b")).toBeNull();
  });
});

// NOTE: Not literal names, the ICU data of an engine may lack `dz`.
const part = (month: "long" | "short") =>
  new Intl.DateTimeFormat("dz", { calendar: "gregory", month })
    .formatToParts(new Date(2024, 0, 15))
    .find(({ type }) => type === "month")!.value;

describe("Intl names", () => {
  it("should not repeat the prefix of a Dzongkha month", () => {
    expect(yuga("2024-01-15").locale("dz").format("MMMM")).toBe(part("long"));
    expect(yuga("2024-01-15").locale("dz").format("MMM")).toBe(part("short"));
  });

  it("should keep the literal of a month in another calendar", () => {
    expect(
      yuga("2024-05-15").locale("ja").chronology("japanese").format("MMMM"),
    ).toBe("5月");
    expect(
      yuga("2024-05-15").locale("ja").chronology("japanese").format("MMM"),
    ).toBe("5月");
  });

  it("should write localized templates in the Gregorian calendar", () => {
    for (const name of ["ps", "fa", "fa-AF", "ckb-IR"]) {
      const text = yuga("2024-05-15").locale(name).format("LL");

      expect(text).not.toMatch(/AP|١٤٠٣|۱۴۰۳/);
      expect(text).toMatch(/2024|۲۰۲۴|٢٠٢٤/);
    }
  });

  it("should parse a Japanese month name", () => {
    expect(yuga("5月", "MMMM", "ja").month()).toBe(4);
    expect(
      yuga("2024年5月15日", "YYYY年MMMMD日", "ja").format("YYYY-MM-DD"),
    ).toBe("2024-05-15");
  });
});

describe("Factories", () => {
  it("should keep the default chronology and the locale of each factory", async () => {
    const root = base.with(chronology);
    const first = root.chronology("persian");
    const second = await root.locale("he-u-ca-hebrew");

    expect(first("2024-05-15", { zone: "UTC" }).chronology()).toBe("persian");
    expect(second("2024-05-15", { zone: "UTC" }).chronology()).toBe("hebrew");
    expect(root("2024-05-15", { zone: "UTC" }).chronology()).toBe("iso8601");
    expect(
      (<{ chronology?(): unknown }>(
        (<unknown>base("2024-05-15", { zone: "UTC" }))
      )).chronology?.(),
    ).toBeUndefined();
    expect(first.chronology()).toBe("persian");
    expect(second.chronology()).toBe("hebrew");
    expect(root.chronology()).toBe("iso8601");
  });

  it("should make a new factory for a chronology, and keep the factory for the one it has", async () => {
    const root = base.with(chronology);
    const hebrew = root.chronology("hebrew");

    expect(hebrew).not.toBe(root);
    expect(root.chronology("iso8601")).toBe(root);
    expect(hebrew.chronology("hebrew")).toBe(hebrew);
    expect(hebrew.chronology("persian").chronology()).toBe("persian");
    expect(hebrew.chronology()).toBe("hebrew");
    // NOTE: An unknown id is the same factory.
    expect(hebrew.chronology(<base.Chronology>"no-such-calendar")).toBe(hebrew);
    // NOTE: A locale tag with a calendar is a factory with both.
    const tagged = await root.locale("he-u-ca-hebrew");

    expect(tagged.locale()).toBe("he");
    expect(tagged.chronology()).toBe("hebrew");
    expect(tagged("2024-05-15").locale()).toBe("he");
  });

  it("should not change the factory the addon was installed on", () => {
    const plain = base.with(weeks);
    const withChronology = plain.with(chronology);

    expect(
      (<{ chronology?(): unknown }>(
        (<unknown>plain("2024-05-15"))
      )).chronology?.(),
    ).toBeUndefined();
    expect(withChronology("2024-05-15").chronology()).toBe("iso8601");
  });
});
