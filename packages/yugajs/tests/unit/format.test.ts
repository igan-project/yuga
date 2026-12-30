import { format } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { en } from "@/addons/locales/registry.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import moment from "moment";
import { test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import * as arb from "./arbitraries.js";
import { checkRatio } from "./helpers.js";
import { valid } from "../shared/valid.js";

const yuga = valid(base.with(format, locales));

/**
 * Compares `format` against Day.js core, `TZ` is pinned to "America/New_York" (see
 * `vitest.config.ts`) so offsets and DST transitions are deterministic.
 */
describe("format", () => {
  it("should format unclosed brackets in linear time, and literals up to 256 characters", () => {
    // NOTE: An unclosed bracket used to scan to the end from every `[` (quadratic, seconds here):
    // 8 times the brackets took 64 times as long.
    checkRatio(
      (index) => yuga(0).format("[".repeat(8e3) + index),
      (index) => yuga(0).format("[".repeat(1e3) + index),
      24
    );
    expect(yuga(0).format("[".repeat(1e5))).toBe("[".repeat(1e5));
    expect(yuga(0).format(`[${"a".repeat(256)}]`)).toBe("a".repeat(256));
    expect(yuga(0).format(`[YYYY ${"a".repeat(200)}] YYYY`)).toBe(
      `YYYY ${"a".repeat(200)} ${dayjs(0).format("YYYY")}`
    );
  });

  const dates = [
    "2024-05-15 10:20:30.040",
    "2024-01-01 00:05:09.005",
    "2024-12-31 23:59:59.999",
    "2024-02-29 12:00",
    "1999-07-04 13:07:08.100",
    "1970-01-01",
    // NOTE: DST, 02:30 doesn't exist (moves forward) and 01:30 happens twice (the earlier offset).
    "2024-03-10 02:30",
    "2024-03-10 01:59:59",
    "2024-11-03 01:30",
    "2024-11-03 03:00",
    1715767230040,
    -1,
    0,
  ];

  const coreTokens = [
    "YY",
    "YYYY",
    "M",
    "MM",
    "MMM",
    "MMMM",
    "D",
    "DD",
    "d",
    "dd",
    "ddd",
    "dddd",
    "H",
    "HH",
    "h",
    "hh",
    "a",
    "A",
    "m",
    "mm",
    "s",
    "ss",
    "SSS",
    "Z",
    "ZZ",
  ];

  describe.each(dates)("%j", (date) => {
    it.each(coreTokens)("should format %s the same as Day.js", (token) => {
      expect(yuga(date).format(token)).toBe(dayjs(date).format(token));
    });

    it("should format the default template the same as Day.js", () => {
      expect(yuga(date).format()).toBe(dayjs(date).format());
      expect(yuga(date).format("")).toBe(dayjs(date).format(""));
    });
  });

  const templates = [
    "YYYY-MM-DD HH:mm:ss.SSS",
    "YYYY-MM-DDTHH:mm:ssZ",
    "YYYY-MM-DD[T]HH:mm:ss.SSS[Z]",
    "dddd, MMMM D, YYYY h:mm A",
    "ddd MMM DD YY hh:mm:ss a ZZ",
    "[Today is] dddd",
    "[YYYY] YYYY [MM]",
    "[]",
    "[[nested]]",
    "[unclosed",
    "MMMMM DDDD YYYYYY ddddd",
    "Hmm Hm hmm",
    "HH:mm:ss.SSS S",
    "x X k kk",
    "Literal text: hello, there (core tokens only)",
    "constructor",
    "__proto__",
    "日期 YYYY年M月D日",
  ];

  it.each(templates)("should format %j the same as Day.js", (template) => {
    for (const date of dates) {
      expect(yuga(date).format(template)).toBe(dayjs(date).format(template));
    }
  });

  // NOTE: Years past 9999 differ from Day.js (ISO 8601 expanded years), the edges of the range
  // (±8.64e15) are left out.
  test.prop([arb.epoch({ edges: false }), arb.template], { numRuns: 300 })(
    "should format any template the same as Day.js",
    (epoch, template) => {
      // NOTE: Four or more `S` are digits of the fraction here, Day.js writes `SSS` and then `S`.
      const own = template.replaceAll(/S{4,}/g, "SSS");

      expect(yuga(epoch).format(own)).toBe(dayjs(epoch).format(own));
    }
  );

  it("should write 4 to 9 digits of the fraction of a second", () => {
    const date = yuga.utc("2024-05-15T10:00:00.012345678Z");

    expect(date.format("SSS SSSS SSSSS SSSSSS SSSSSSS SSSSSSSS SSSSSSSSS")).toBe(
      "012 0123 01234 012345 0123456 01234567 012345678"
    );
    expect(yuga.utc("2024-05-15T10:00:00.5Z").format("SSSSSS")).toBe("500000");
  });

  it("should return the same output from a cached template", () => {
    const instance = yuga("2024-05-15 10:20:30.040");

    expect(instance.format("YYYY-MM-DD")).toBe(instance.format("YYYY-MM-DD"));
    expect(yuga("2023-01-02").format("YYYY-MM-DD")).toBe("2023-01-02");
  });

  it("should format more templates than it caches", () => {
    const instance = yuga("2024-05-15T10:20:30");

    // NOTE: 1000 templates are cached, a full cache drops all of them (see `compile`).
    expect(instance.format("[first] dddd HH:mm")).toBe("first Wednesday 10:20");

    for (let pass = 0; pass < 2; pass += 1) {
      for (let index = 0; index < 2500; index += 1) {
        expect(instance.format(`[order ${index}] HH:mm`)).toBe(`order ${index} 10:20`);
        // NOTE: Used while the cache fills, it's dropped and compiled again.
        expect(instance.format("D MMMM YYYY")).toBe("15 May 2024");
      }
    }

    expect(instance.format("[first] dddd HH:mm")).toBe("first Wednesday 10:20");
    expect(instance.format("[constructor]")).toBe("constructor");
  });

  it("should format invalid instances as Invalid Date", () => {
    for (const parsable of [null, "garbage", Number.NaN]) {
      expect(yuga(parsable).format()).toBe(dayjs(parsable).format());
      expect(yuga(parsable).format("YYYY")).toBe("Invalid Date");
    }
  });

  it("should use the locale's invalidDate", () => {
    yuga.define({ locales: { "fmt-nope": { ...en, name: "fmt-nope", invalidDate: "Nope" } } });
    expect(yuga(null).locale("fmt-nope").format("YYYY")).toBe("Nope");
  });

  it("should pad years the same as Day.js", () => {
    // NOTE: Day.js reads "0050" as 1950 when parsing, build both from the same epoch.
    for (const year of [50, 999, 2024]) {
      const epoch = new Date(0).setFullYear(year, 0, 1);

      expect(yuga(epoch).format("YYYY YY")).toBe(dayjs(epoch).format("YYYY YY"));
    }
  });

  it("should write 2 digits for YY of the years 0-9 like Moment.js", () => {
    // NOTE: Day.js gives "5", see the intentional differences.
    expect(yuga(new Date(0).setFullYear(5, 0, 1)).format("YYYY YY")).toBe("0005 05");
  });

  // NOTE: The year tokens table of https://yuga.igan.dev/about/dayjs-parity/.
  it.each([
    [-1, "-000001 -01", "00-1 -1", "-01"],
    [-100, "-000100 00", "-100 00", "00"],
    [5, "0005 05", "0005 5", "05"],
    [2024, "2024 24", "2024 24", "24"],
    [10000, "+010000 00", "10000 00", "00"],
  ])("should format the year %d as ISO 8601", (year, expected, dayjsFormat, momentYY) => {
    const epoch = new Date(0).setFullYear(year, 0, 1);

    expect(yuga(epoch).format("YYYY YY")).toBe(expected);
    expect(dayjs(epoch).format("YYYY YY")).toBe(dayjsFormat);
    expect(moment(epoch).format("YY")).toBe(momentYY);
  });

  it("should write years past 9999 as ISO 8601 expanded years", () => {
    // NOTE: Day.js gives "12345", see the intentional differences.
    expect(yuga(new Date(0).setFullYear(12345, 0, 1)).format("YYYY YY")).toBe("+012345 45");
  });

  describe("Time zones", () => {
    const zones = [
      "UTC",
      "Asia/Kolkata",
      "Asia/Kathmandu",
      "America/St_Johns",
      "Europe/London",
      "Pacific/Chatham",
      "Australia/Lord_Howe",
      "America/Los_Angeles",
    ];

    describe.each(zones)("%s", (zone) => {
      const instants = [
        "2024-05-15T10:20:30.040Z",
        "2024-01-15T23:59:59Z",
        "2024-03-31T00:59:59Z",
        "2024-03-31T01:00:00Z",
      ];

      it.each(instants)("should format %s in the time zone", (instant) => {
        const zoned = Temporal.Instant.from(instant).toZonedDateTimeISO(zone);
        // NOTE: UTC is "Z", the same as Day.js's `utc` plugin and Moment.js.
        const expected = `${zoned.toPlainDateTime().toString({ smallestUnit: "second" })}${zone === "UTC" ? "Z" : zoned.offset}`;

        expect(yuga(zoned).format()).toBe(expected);
        expect(yuga(zoned).format("ZZ")).toBe(zoned.offset.replace(":", ""));
        expect(yuga(zoned).format("dddd MMMM D H")).toBe(
          `${zoned.toLocaleString("en", { weekday: "long" })} ${zoned.toLocaleString("en", { month: "long" })} ${zoned.day} ${zoned.hour}`
        );
      });
    });

    it("should format UTC instances", () => {
      const instance = yuga("2024-05-15 10:20:30", { utc: true });

      // NOTE: The same as Day.js's `utc` plugin and Moment.js.
      expect(instance.format()).toBe("2024-05-15T10:20:30Z");
      expect(instance.format("Z")).toBe("+00:00");
    });
  });

  describe("Extra tokens (compared against Moment.js)", () => {
    const extras = [
      "2024-01-01",
      "2024-02-29 13:00",
      "2024-05-15",
      "2024-08-22",
      "2024-12-30",
      "2021-01-03",
      "2020-12-31",
      "2027-01-01",
    ];

    it.each(extras)("should format Do and Q of %s the same as Moment.js", (date) => {
      expect(yuga(date).format("Do Q")).toBe(moment(date).format("Do Q"));
    });

    // NOTE: `yugajs/addons/weeks` adds them (see `weeks.test.ts`), the same as Day.js without its
    // `weekOfYear` and `isoWeek` addons.
    it("should keep w, ww, W and WW as literal text", () => {
      expect(yuga("2021-01-03").format("w ww W WW")).toBe("w ww W WW");
      expect(dayjs("2021-01-03").format("w ww W WW")).toBe("w ww W WW");
    });

    it("should format Do for every date the same as Moment.js", () => {
      for (let date = 1; date <= 31; date += 1) {
        const instance = new Date(2024, 0, date);

        expect(yuga(instance).format("Do")).toBe(moment(instance).format("Do"));
      }
    });

    it("should format Do the same as Day.js's en (without the brackets)", () => {
      expect(yuga("2024-05-22").format("Do")).toBe(
        String(dayjs.Ls["en"]?.ordinal?.(22)).slice(1, -1)
      );
    });

    it("should remove the brackets of Day.js style ordinals", () => {
      yuga.define({
        locales: { "fmt-brackets": { ...en, name: "fmt-brackets", ordinal: (n) => `[${n}er]` } },
      });
      expect(yuga("2024-05-01").locale("fmt-brackets").format("Do")).toBe("1er");
    });
  });

  describe("Locales with missing names", () => {
    const short = "short-names";

    it("should format the missing names as empty", () => {
      yuga.define({
        locales: {
          [short]: {
            ...en,
            name: short,
            months: [],
            weekdays: [],
            monthsShort: undefined,
            weekdaysShort: undefined,
            weekdaysMin: undefined,
          },
        },
      });
      expect(yuga(0).locale(short).format("MMM")).toBe("");
      expect(yuga(0).locale(short).format("MMMM")).toBe("");
      expect(yuga(0).locale(short).format("dddd")).toBe("");
      // NOTE: The day of the epoch in the system's time zone (December 31 west of UTC).
      expect(yuga(0).locale(short).format("D MMMM")).toBe(`${new Date(0).getDate()} `);
    });
  });

  describe("Ordinals with a single bracket", () => {
    it("should keep an opening or a closing bracket", () => {
      yuga.define({
        locales: {
          "fmt-ob": { ...en, name: "fmt-ob", ordinal: (n) => `${n}[a` },
          "fmt-cb": { ...en, name: "fmt-cb", ordinal: (n) => `${n}]a` },
        },
      });
      expect(yuga("2024-05-01").locale("fmt-ob").format("Do")).toBe("1[a");
      expect(yuga("2024-05-01").locale("fmt-cb").format("Do")).toBe("1]a");
    });
  });
});
