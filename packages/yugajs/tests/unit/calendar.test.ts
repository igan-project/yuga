import { yuga as olderCore } from "@/index.js";
import { calendar as olderCalendar } from "@/addons/calendar/index.js";
import { inOlder, parentPack } from "./helpers.js";
import { locales } from "@/addons/locales/index.js";
// cspell:ignore aujourd demain hier mañana
import { calendar } from "@/addons/calendar/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import dayjsCalendar from "dayjs/plugin/calendar.js";
import { afterEach, describe, expect, it, vi } from "vitest";

dayjs.extend(dayjsCalendar);

// NOTE: Only the expectations use localized formats, `calendar` itself needs none.
import { packed } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

const yuga = valid(base.with(locales, calendar, localizedFormat));

afterEach(() => {
  vi.useRealTimers();
});

const reference = "2024-05-15T10:20:30";
const start = new Date("2024-05-15T00:00:00").getTime();
// NOTE: Each bucket's edges (-6, -1, 0, 1, 2 and 7 days from the start of the reference's day), a
// millisecond either side, plus the middle of every bucket.
const edges = [-7, -6, -2, -1, 0, 1, 2, 7];
const offsets = [
  ...edges.flatMap((days) => [days * 864e5 - 1, days * 864e5, days * 864e5 + 1]),
  ...[-10, -5, -3, -1.5, -0.5, 0.25, 0.75, 1.5, 3, 5, 6.5, 8, 30].map((days) => days * 864e5),
];

// NOTE: The days between the start of the reference's day and the instant: before -6 or from 7
// it's the date, from -6 the last week's day, from -1 yesterday, from 0 today, from 1 tomorrow,
// from 2 the next week's day.
const expected = (days: number, at: number) =>
  dayjs(at).format(
    days < -6
      ? "MM/DD/YYYY"
      : days < -1
        ? "[Last] dddd [at] h:mm A"
        : days < 0
          ? "[Yesterday at] h:mm A"
          : days < 1
            ? "[Today at] h:mm A"
            : days < 2
              ? "[Tomorrow at] h:mm A"
              : days < 7
                ? "dddd [at] h:mm A"
                : "MM/DD/YYYY"
  );

describe("calendar (en, against Day.js)", () => {
  it("Should match Day.js in every bucket and at its edges", () => {
    for (const offset of offsets) {
      const at = start + offset;

      expect(yuga(at).calendar(reference), `${offset}`).toBe(dayjs(at).calendar(reference));
    }
  });

  it("Should put the days on and around a DST change in the bucket of Temporal's days", () => {
    // NOTE: 2024-03-10 is 23 hours and 2024-11-03 is 25 in New York. Elsewhere a midnight can be
    // skipped (Havana's 2024-03-10): Temporal's start of the day, then the wall clocks between it
    // and the instant, in days, are the oracle of the bucket. The wording is Day.js's.
    const zone = Temporal.Now.timeZoneId();
    for (const day of ["2024-03-10", "2024-03-09", "2024-03-11", "2024-11-03", "2024-11-02"]) {
      const first = Temporal.PlainDate.from(day).toZonedDateTime(zone);

      for (const hours of [-1, 0, 1, 12, 23, 24, 25, 47, 48, 49, 144, 145, 167, 168, 169]) {
        for (const sign of [-1, 1]) {
          const at = first.add({ hours: sign * hours });

          for (const ref of [`${day}T12:00:00`, `${day}T00:00:00`, `${day}T23:59:59.999`]) {
            const refStart = Temporal.PlainDateTime.from(ref).toZonedDateTime(zone).startOfDay();
            const days = refStart
              .toPlainDateTime()
              .until(at.toPlainDateTime(), { largestUnit: "hour" })
              .total("day");

            expect(yuga(at.epochMilliseconds).calendar(ref), `${day} ${sign * hours}h ${ref}`).toBe(
              expected(days, at.epochMilliseconds)
            );
          }
        }
      }
    }
  });

  it("Should use a reference of any kind", () => {
    const at = yuga("2024-05-16T09:00");

    expect(at.calendar(yuga(reference))).toBe(dayjs("2024-05-16T09:00").calendar(dayjs(reference)));
    expect(at.calendar(new Date(reference))).toBe(
      dayjs("2024-05-16T09:00").calendar(new Date(reference))
    );
    expect(at.calendar(reference)).toBe("Tomorrow at 9:00 AM");
  });

  it("Should use now without a reference", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-05-15T10:20:30"));

    for (const offset of offsets) {
      const at = start + offset;

      expect(yuga(at).calendar()).toBe(dayjs(at).calendar());
    }
  });

  it("Should use custom template formats", () => {
    const formats = {
      sameDay: "[Now] HH:mm",
      nextDay: "[Next] D MMM",
      lastDay: "[Prev] D MMM",
      nextWeek: "ddd",
      lastWeek: "[Was] ddd",
      sameElse: "YYYY/M/D",
    };

    for (const offset of offsets) {
      const at = start + offset;

      expect(yuga(at).calendar(reference, formats), `${offset}`).toBe(
        dayjs(at).calendar(reference, formats)
      );
    }
  });

  it("Should fall back to English for the missing keys of the formats", () => {
    const formats = { sameDay: "[Now]" };

    for (const offset of offsets) {
      const at = start + offset;

      expect(yuga(at).calendar(reference, formats), `${offset}`).toBe(
        dayjs(at).calendar(reference, formats)
      );
    }
  });

  it("Should fall back to English for empty formats, like Day.js", () => {
    const formats = {
      sameDay: "",
      nextDay: null,
      lastDay: undefined,
      nextWeek: "",
    };

    for (const offset of offsets) {
      const at = start + offset;

      expect(yuga(at).calendar(reference, formats as never), `${offset}`).toBe(
        dayjs(at).calendar(reference, formats as never)
      );
    }
  });

  it("Should use function formats, with the instance as this and now as the argument", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-06-01T08:00:00"));

    const seen: string[] = [];
    const formats = {
      sameDay(this: base.Yuga, now: base.Yuga) {
        seen.push((<base.Yuga<"format">>now).format());

        return `same ${(<base.Yuga<"format">>this).format("HH")}`;
      },
      nextWeek: "[Next] dddd",
    };

    expect(yuga("2024-05-15T09:00").calendar(reference, formats)).toBe("same 09");
    expect(seen).toEqual([yuga().format()]);
    expect(yuga("2024-05-20T09:00").calendar(reference, formats)).toBe(
      dayjs("2024-05-20T09:00").calendar(reference, formats as never)
    );
  });

  it("Should be invalid like format when invalid", () => {
    expect(yuga("nope").calendar(reference)).toBe("Invalid Date");
  });
});

describe("calendar (time zones)", () => {
  it("Should compare days in the instance's time zone", () => {
    // NOTE: 2024-05-16T02:00Z is the 15th in New York and the 16th in Tokyo.
    const at = "2024-05-16T02:00:00Z";
    const ref = "2024-05-15T10:00:00Z";

    expect(yuga.tz(at, "America/New_York").calendar(ref)).toBe("Today at 10:00 PM");
    expect(yuga.tz(at, "Asia/Tokyo").calendar(ref)).toBe("Tomorrow at 11:00 AM");
  });

  it("Should read a string reference in the default time zone", () => {
    const kiritimati = yuga.tz.default("Pacific/Kiritimati");
    const date = kiritimati("2024-05-15 12:00");

    // NOTE: 23:00 on the 14th in Kiritimati (UTC+14) is the 14th there, and 05:00 on the 14th in
    // New York.
    expect(read(date).calendar("2024-05-14 23:00")).toBe("Tomorrow at 12:00 PM");
    expect(read(date).calendar("2024-05-15 01:00")).toBe("Today at 12:00 PM");
    expect(read(date).calendar(read(kiritimati("2024-05-16 01:00")))).toBe("Yesterday at 12:00 PM");
    expect(read(date).tz("America/New_York").calendar("2024-05-15 01:00")).toBe("Today at 6:00 PM");
  });

  it("Should count the days of the years 0-99 as written", () => {
    // NOTE: `Date.UTC` reads the years 0-99 as 1900-1999, the last day of 99 was 1900 years after
    // the year 100.
    const newYear = yuga.utc("0100-01-01T12:00");

    expect(yuga.utc("0099-12-31T10:00").calendar(newYear)).toBe("Yesterday at 10:00 AM");
    expect(yuga.utc("0100-01-02T10:00").calendar(newYear)).toBe("Tomorrow at 10:00 AM");
    expect(yuga.utc("0099-12-27T10:00").calendar(newYear)).toBe("Last Sunday at 10:00 AM");
    expect(yuga.utc("0000-01-01T10:00").calendar(yuga.utc("0000-01-01"))).toBe("Today at 10:00 AM");
  });
});

const word = (name: string, offset: number) => {
  const text = new Intl.RelativeTimeFormat(name, { numeric: "auto" }).format(offset, "day");

  return text.charAt(0).toLocaleUpperCase(name) + text.slice(1);
};

describe("calendar (other locales)", () => {
  it.each(["fr", "de", "es", "ja", "ar", "pt-br", "ru", "he", "zh-cn"])(
    "Should say the days of %s with Intl",
    (name) => {
      const at = (days: number) => yuga("2024-05-15T10:20").add(days, "day").locale(name);

      for (const days of [0, 1, -1]) {
        expect(at(days).calendar(reference)).toBe(`${word(name, days)} ${at(days).format("LT")}`);
      }

      for (const days of [3, -3]) {
        expect(at(days).calendar(reference)).toBe(
          `${at(days).format("dddd")} ${at(days).format("LT")}`
        );
      }

      for (const days of [10, -10]) {
        expect(at(days).calendar(reference)).toBe(at(days).format("L"));
      }
    }
  );

  it("Should have the known French words", () => {
    const at = yuga("2024-05-15T14:05").locale("fr");

    expect(at.calendar(reference)).toBe("Aujourd’hui 14:05");
    expect(at.add(1, "day").calendar(reference)).toBe("Demain 14:05");
    expect(at.add(-1, "day").calendar(reference)).toBe("Hier 14:05");
    expect(at.add(3, "day").calendar(reference)).toBe("samedi 14:05");
    expect(at.add(30, "day").calendar(reference)).toBe("14/06/2024");
  });

  it("Should use the formats over Intl", () => {
    const at = yuga("2024-05-16T09:00").locale("fr");

    expect(at.calendar(reference, { nextDay: "[Mañana] HH:mm" })).toBe("Mañana 09:00");
    // NOTE: Like Day.js, a missing key of a given object is English's.
    expect(at.calendar(reference, { sameDay: "[x]" })).toBe("Tomorrow at 9:00 AM");
  });

  it("Should use a custom locale's calendar object", () => {
    // NOTE: Not a literal in the call: `calendar` is the type of an addon `define` doesn't name.
    const xx = {
      months: yuga.en.months,
      weekdays: yuga.en.weekdays,
      ordinal: yuga.en.ordinal,
      calendar: {
        sameDay: "[Hoy] HH:mm",
        nextDay: () => "mañana",
        sameElse: "YYYY",
      },
    };

    yuga.define({ locales: { "xx-cal": xx } });

    const at = yuga("2024-05-15T09:00").locale("xx-cal");

    expect(at.calendar(reference)).toBe("Hoy 09:00");
    expect(at.add(1, "day").calendar(reference)).toBe("mañana");
    expect(at.add(30, "day").calendar(reference)).toBe("2024");
    // NOTE: Its other buckets are English's, `Intl` doesn't know the name.
    expect(at.add(-1, "day").calendar(reference)).toBe("Yesterday at 9:00 AM");
    // NOTE: The formats argument wins over the locale's.
    expect(at.calendar(reference, { sameDay: "[Now]" })).toBe("Now");
  });
});

describe("formats on a prototype", () => {
  it("are honoured, the same as own ones", () => {
    const formats = Object.create({ sameElse: "[proto]" });

    expect(yuga(reference).calendar("2020-01-01", formats)).toBe("proto");
  });
});

// NOTE: Safari on macOS has Apple's data, these are CLDR's text, the same in every engine (#444).
const words = async (name: string) => {
  // NOTE: CLDR's day periods are in the word packs (an engine's data differs).
  const loaded = await packed(yuga, name);

  return [-1, 0, 1].map((offset) =>
    loaded("2024-05-16T09:00:00")
      .locale(name)
      .calendar(loaded("2024-05-16T09:00:00").add(-offset, "day"))
  );
};

describe("the day words the same in every engine (#444)", () => {
  it("should write Swedish's day words apart", async () => {
    expect(await words("sv")).toEqual(["I går 09:00", "I dag 09:00", "I morgon 09:00"]);
  });

  it("should write Hindi's tomorrow as कल", async () => {
    expect(await words("hi")).toEqual(["कल 9:00 AM", "आज 9:00 AM", "कल 9:00 AM"]);
  });
});

describe("calendar's yesterday in locales Safari writes differently (#444)", () => {
  // cspell:disable
  it.each([
    ["ur", "گزشتہ کل 12:30 PM"],
    ["ur-IN", "گزشتہ کل 12:30 PM"],
  ])("should write yesterday of %s as %s", async (name, text) => {
    expect(
      (await packed(yuga, name))
        .utc("2024-06-24T12:30:00")
        .locale(name)
        .calendar(yuga.utc("2024-06-25T12:30:00"))
    ).toBe(text);
  });
  // cspell:enable

  // cspell:disable
  // NOTE: Apple's data (Safari on macOS) writes Punjabi's and Urdu's yesterday as their tomorrow.
  it.each([
    ["pa", "ਕੱਲ੍ਹ", -1, "ਬੀਤਿਆ ਕੱਲ੍ਹ 12:30 PM"],
    ["ur", "کل", -1, "گزشتہ کل 12:30 PM"],
    ["pa", "ਕੱਲ੍ਹ", 1, "ਕੱਲ੍ਹ 12:30 PM"],
  ])("should fix %s's %s of Apple's data for %i days", async (name, spoken, days, text) => {
    const loaded = await packed(yuga, name);
    const spy = vi.spyOn(Intl.RelativeTimeFormat.prototype, "format").mockReturnValue(spoken);

    try {
      expect(
        loaded
          .utc("2024-06-25T12:30:00")
          .add(days, "day")
          .locale(name)
          .calendar(yuga.utc("2024-06-25T12:30:00"))
      ).toBe(text);
    } finally {
      spy.mockRestore();
    }
  });
  // cspell:enable
});

describe("word packs of the day words (#444)", () => {
  // cspell:disable
  // NOTE: Chromium builds ship without the data of some locales (Kinyarwanda's), their text is English's.
  it.skipIf(Intl.RelativeTimeFormat.supportedLocalesOf("rw").length === 0)(
    "should write CLDR's yesterday, today and tomorrow of Kinyarwanda from its pack",
    async () => {
      const loaded = await packed(yuga, "rw");

      const now = loaded("2024-05-15T10:20:30").locale("rw");

      expect(loaded("2024-05-14T12:30:00").locale("rw").calendar(now)).toBe("Ejo 12:30");
      expect(loaded("2024-05-15T12:30:00").locale("rw").calendar(now)).toBe("Uyu munsi 12:30");
      expect(loaded("2024-05-16T12:30:00").locale("rw").calendar(now)).toBe("Ejo 12:30");
    }
  );
  // cspell:enable
});

describe("a pack's parent in an older ICU", () => {
  it("should write the day as the parent does", () => {
    inOlder(["ja-jp"], () => {
      const factory = valid(olderCore.with(olderCalendar)).locale("en-SB", [
        parentPack("ja-JP", "en-SB"),
      ]);
      const day = factory.utc("2024-03-01T12:00");

      expect(read(day).calendar(read(day))).toContain("今日");
    });
  });
});
