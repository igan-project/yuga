// cspell:ignore dydd сарын בינואר
import { yuga as olderCore } from "@/index.js";
import { parseFormat as olderParseFormat } from "@/addons/parse-format/index.js";
import { inOlder, parentPack } from "./helpers.js";
import { bounds } from "@/addons/bounds/index.js";
import { locales } from "@/addons/locales/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { yuga as base, type yuga as yugaType } from "@/index.js";
import { parseFormat } from "@/addons/parse-format/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import momentParseFormat from "moment-parseformat";
import { describe, expect, it } from "vitest";
import * as arb from "./arbitraries.js";
import { valid } from "../shared/valid.js";

const yuga = valid(base.with(locales, customParseFormat, parseFormat, bounds));

// NOTE: The strings of moment-parseformat's own tests (https://github.com/gr2m/moment-parseformat,
// its `test` directory has 3800 of them): the dates, times and offsets it combines, and the ones it
// tests alone (ISO strings, time zone names, epochs, dates of 2 numbers). They aren't in the
// package, so the combinations are made here and the expected formats are moment-parseformat's own.

const DATES = [
  "Thursday",
  "Thursday, February 6th, 2014",
  "2014-01-10",
  "August 26, 2014",
  "10/8/2014",
  "October 27 2015",
  "Feb 1 2016",
  "March",
  "March 4th",
  "4-March-18",
  "03/04/18",
  "03/04/2018",
  "03/4/18",
  "03/4/2018",
  "04-Mar-2018",
  "04-March",
  "04-March-2018",
  "3/04/18",
  "3/04/2018",
  "3/4/18",
  "3/4/2018",
  "4 March '18",
  "4-Mar-18",
  "4-March",
  "Mar 04 '12",
  "Mar 04, 2012",
  "Mar 18",
  "Mar 2018",
  "Mar 4, 2012",
  "Mar 4th 2018",
  "Mar-18",
  "Mar-2018",
  "March '18",
  "March 04 '12",
  "March 04, 2012",
  "March 18",
  "March 2018",
  "March 4 '12",
  "March 4, 2012",
  "March 4th '18",
  "March 4th 18",
  "March 4th 2018",
  "March 4th, 2018",
  "March-18",
  "March-2018",
  "March/4th",
  "Sun, Mar 04 '12",
  "Sun, Mar 04, 2012",
  "Sun, Mar 4, 2012",
  "Sun, March 04 '12",
  "Sun, March 04, 2012",
  "Sun, March 4 '12",
  "Sun, March 4, 2012",
  "Sunday, Mar 04 '12",
  "Sunday, Mar 04, 2012",
  "Sunday, Mar 4 '12",
  "Sunday, Mar 4, 2012",
  "Sunday, March 04 '12",
  "Sunday, March 04, 2012",
  "Sunday, March 4 '12",
  "Sunday, March 4, 2012",
  "02/03/14",
  "1.1.2010",
  "9-17-1980",
  "August 06, 2014",
  "3-1-81",
  "01-01-2015",
  "1434575583",
  "1318781876406",
  "3/15",
  "03/15",
  "11/15",
  "15/3",
  "03/12",
  "3/3",
  "13/2",
  "03/03",
  "13/02",
  "3/12",
  "February 6th, 2014 9.20",
  "2.2.2014 09.20",
  "2.2.2014 11.20",
  "2.2.2014 9.02",
  "31/12/2013",
  "12/31/2013",
  "31-12-2013",
  "12-31-2013",
  "1-01-2016",
  "30/01/16",
  "05 2015",
  "19-feb-1990",
  "12-83",
  "01-01",
  "04-Mar",
  "4 Mar '18",
  "4-Mar",
  "Mar '18",
  "Mar 4 '12",
  "Mar 4th",
  "Mar 4th '18",
  "Sun, Mar 4 '12",
  "04/03/18",
  "04/03/2018",
  "04/3/18",
  "04/3/2018",
  "4/03/18",
  "4/03/2018",
  "4/3/18",
  "4/3/2018",
];

const TIMES = [
  "9:20pm",
  "20:00:15",
  "02:30pm",
  "5:08:35 PM",
  "5:08:35am",
  "11:28:32.0",
  "11:28:32.01",
  "11:28:32.012",
  "1:03:22.111",
  "1:03:22.11",
  "1:03:22.1",
  "9:00 pm",
  "00:05:00",
  "00:05",
  "00",
  "09 PM",
  "09 pm",
  "09:00 PM",
  "09:00 pm",
  "09:00:00 PM",
  "09:00:00 pm",
  "23:00:00",
  "23:00",
  "23",
  "24:00:00",
  "24:00",
  "24",
  "9 PM",
  "9 pm",
  "9:00 PM",
  "9:00:00 PM",
  "9:00:00 pm",
];

const OTHERS = [
  "23:20",
  "2014-09-04T01:20:28+02:00",
  "2014-23-04T01:20:28.888+02:00",
  "2014-09-04T01:20:28.888+02:00",
  "2014-09-04T01:20:28.888-02:00",
  "2014-09-04T01:20:28.888Z",
  "2014-23-04T01:20:28.888+0200",
  "2014-09-04T01:20:28.888+0200",
  "2014-09-04T01:20:28.888-0200",
  "2014-09-04T01:20:28+0200",
  "Aug 11 2015 11:20p",
  "Aug 11 2015 11:20a",
  "Aug 11 2015 11:20P",
  "Aug 11 2015 11:20A",
  "Thu Feb 04 2016 16:14:40 GMT-0700",
  "2018-12-30T11:23:21",
  "2017-04-10T23:27:16Z",
  "2017-09-21T11:54:50Z",
  "2017-10-01T03:20:39Z",
  "2016-12-25T14:19:36Z",
  "2017-05-26T20:34:55Z",
  "2017-03-03T20:00:04Z",
  "2017-01-30T04:29:36Z",
  "2017-11-07T09:50:32Z",
  "2017-07-15T22:25:10Z",
  "2017-09-27T18:36:26Z",
  "2017-08-04T18:56:17Z",
  "2017-11-01T01:27:03Z",
  "2017-01-12T02:18:42Z",
  "2017-08-11T01:58:04Z",
  "2017-04-29T04:44:39Z",
  "2017-06-14T11:08:30Z",
  "2017-08-22T09:25:44Z",
  "2016-12-13T05:05:14Z",
  "2016-12-24T14:58:02Z",
  "2017-07-25T16:29:34Z",
  "Thursday 9:20pm",
  "Thursday at 9:20pm",
  "2014-01-10 20:00:15",
  "Thursday, February 6th, 2014 9:20pm",
  "August 26, 2014 5:08 PM",
];

/**
 * Moment-parseformat's default order of each separator (`preferredOrder` of its own, by separator).
 */
const orderOf = (text: string): "MDY" | "DMY" | "YMD" => {
  const separator = /[/.-]/.exec(text)?.[0];

  return separator === "/" ? "MDY" : separator === "." ? "DMY" : "YMD";
};

/**
 * Whether a format reads the text and writes it back (the offset's text is left out, `format`
 * writes the system's).
 */
const readsBack = (text: string, format: string | undefined) => {
  if (!format) return false;

  const [, zone] = /(Z{1,2})$/.exec(format) ?? [];
  const input = zone ? text.replace(/([+-]\d\d:?\d\d|Z)$/, "") : text;
  const guess = zone ? format.slice(0, -zone.length) : format;
  const instance = yuga.utc(input, guess);

  return instance.isValid() && instance.format(guess) === input;
};

/**
 * What moment-parseformat gives for the same strings, in the format tokens `format` writes: `k` is
 * 24-hour (`24:00`) and `H` for us, and hours of a dot (`9.20`) are `H`, however moment-parseformat
 * writes them.
 */
const comparable = (format: string | undefined) =>
  format
    ?.replace(/kk/g, "HH")
    .replace(/k/g, "H")
    .replace(/[hH]{1,2}\.mm/, "H.mm");

/**
 * The dates without a day, a number after them is an hour for us and a day for moment-parseformat
 * (`"March 23+0700"`).
 */
const NO_DAY = new Set([
  "Thursday",
  "March",
  "Mar 2018",
  "Mar-2018",
  "March-2018",
  "March 2018",
  "March '18",
  "Mar '18",
  "05 2015",
]);

/**
 * Dates of 2 numbers, written by moment-parseformat in the day-month order of its own
 * (`preferredOrder` only applies to dates of 3), and with an unpadded month when the day has 2
 * digits (`15/3`).
 */
const TWO_NUMBERS = /^\d{1,2}[/-]\d{1,2}$/;

describe("moment-parseformat", () => {
  it("should guess the same formats as moment-parseformat", () => {
    const inputs = new Set([...OTHERS, ...DATES]);

    for (const date of DATES) {
      for (const time of TIMES) {
        for (const zone of ["", "+0700", "+07:00"]) {
          if (!TWO_NUMBERS.test(date) && !(zone && NO_DAY.has(date) && /^\d\d?$/.test(time))) {
            inputs.add(`${date} ${time}${zone}`);
          }
        }
      }
    }

    let compared = 0;

    for (const input of inputs) {
      // NOTE: A letter is a meridiem for moment-parseformat (`11:20p`), a letter outside the
      // locale's names for us.
      if (TWO_NUMBERS.test(input) || /\d[apAP]$/.test(input)) continue;

      const preferredOrder = orderOf(input);
      const expected = comparable(momentParseFormat(input, { preferredOrder }));

      // NOTE: Where moment-parseformat gives a format that doesn't read the string (a bare hour
      // after a month: `"Thursday 23"` is `dddd YY`), the string has no right answer to match.
      if (!readsBack(input, expected)) continue;
      expect([input, yuga.parseFormat(input, { preferredOrder })]).toEqual([input, expected]);
      compared += 1;
    }

    expect(compared).toBeGreaterThan(6000);
  });

  it("should guess moment-parseformat's examples", () => {
    for (const [input, format] of <[string | number, string][]>[
      ["Thursday, February 6th, 2014 9:20pm", "dddd, MMMM Do, YYYY h:mma"],
      ["Thursday 9:20pm", "dddd h:mma"],
      ["Thursday at 9:20pm", "dddd [at] h:mma"],
      ["23:20", "H:mm"],
      ["2014-01-10 20:00:15", "YYYY-MM-DD H:mm:ss"],
      ["2014-09-04T01:20:28+02:00", "YYYY-MM-DDTHH:mm:ssZ"],
      ["2014-09-04T01:20:28.888+0200", "YYYY-MM-DDTHH:mm:ss.SSSZZ"],
      ["2017-04-10T23:27:16Z", "YYYY-MM-DDTHH:mm:ssZ"],
      ["Thu Feb 04 2016 16:14:40 GMT-0700", "ddd MMM DD YYYY H:mm:ss [GMT]ZZ"],
      [1397418578, "X"],
      ["1318781876406", "x"],
      ["9-17-1980", "M-D-YYYY"],
      ["31/12/2013", "DD/MM/YYYY"],
      ["4 Mar '18", "D MMM 'YY"],
      ["19-feb-1990", "D-MMM-YYYY"],
      ["05 2015", "MM YYYY"],
      ["12-83", "MM-YY"],
      ["4-March-18 9:00 pm", "D-MMMM-YY h:mm a"],
      ["10/8/2014 5:08:35 PM", "M/D/YYYY h:mm:ss A"],
    ]) {
      expect([input, yuga.parseFormat(input, { preferredOrder: orderOf(`${input}`) })]).toEqual([
        input,
        format,
      ]);
      expect(yuga.parseFormat(input, { preferredOrder: orderOf(`${input}`) })).toBe(
        comparable(momentParseFormat(input, { preferredOrder: orderOf(`${input}`) }))
      );
    }
  });

  it("should differ where documented", () => {
    for (const [input, ours, theirs, preferredOrder] of <
      [string, string, string, "MDY" | "DMY" | "YMD"][]
    >[
      // NOTE: Dates of 2 numbers follow the order, moment-parseformat's is day then month.
      ["03/12", "MM/DD", "DD/MM", "MDY"],
      ["03/12", "DD/MM", "DD/MM", "DMY"],
      ["3/3", "M/D", "D/M", "MDY"],
      // NOTE: A day of 2 digits next to a month of 1 reads both unpadded.
      ["15/3", "D/M", "DD/M", "MDY"],
      ["13/2", "D/M", "DD/M", "MDY"],
      ["3/12", "M/D", "D/MM", "MDY"],
      // NOTE: Hours after a dot are `H` for `format` writes `h` as 1 to 12 only, with `00` padded.
      ["February 6th, 2014 9.02", "MMMM Do, YYYY H.mm", "MMMM Do, YYYY h.mm", "MDY"],
      ["2.2.2014 09.20", "D.M.YYYY HH.mm", "D.M.YYYY H.mm", "DMY"],
      // NOTE: A letter is not a meridiem (`custom-parse-format` can't read it), moment-parseformat
      // guesses `a`.
      ["Aug 11 2015 11:20p", "MMM D YYYY H:mm[p]", "MMM D YYYY h:mma", "MDY"],
      // NOTE: A number after a date without a day is an hour, the same for the hour of 24:00 as
      // `H` (moment-parseformat's `k` isn't in `custom-parse-format`).
      ["03/04/18 24", "MM/DD/YY H", "MM/DD/YY k", "MDY"],
    ]) {
      expect([input, yuga.parseFormat(input, { preferredOrder })]).toEqual([input, ours]);
      expect([input, momentParseFormat(input, { preferredOrder })]).toEqual([input, theirs]);
    }
  });
});

describe("parseFormat", () => {
  it("should be undefined without a date", () => {
    for (const input of ["", "hello", "at", "[at]", "T", "Z", "20241315", "1234567", "-"]) {
      expect([input, yuga.parseFormat(input)]).toEqual([input, null]);
    }
  });

  it("should read numbers as well as strings", () => {
    expect(yuga.parseFormat(1397418578)).toBe("X");
    expect(yuga.parseFormat(1318781876406)).toBe("x");
    expect(yuga.parseFormat(2024)).toBe("YYYY");
  });

  it("should guess dates by the size and place of their numbers", () => {
    for (const [input, format] of <[string, string][]>[
      ["2024-05-15", "YYYY-MM-DD"],
      ["2024-5-5", "YYYY-M-D"],
      ["24-05-15", "DD-MM-YY"],
      ["15/05/2024", "DD/MM/YYYY"],
      ["05/15/2024", "MM/DD/YYYY"],
      ["4/12/2024", "M/D/YYYY"],
      ["12/4/2024", "M/D/YYYY"],
      ["1/2/3", "M/D/YY"],
      ["03/04/18", "MM/DD/YY"],
      ["20240515", "YYYYMMDD"],
      ["20240515T102030", "YYYYMMDDT102030"],
      ["15 2024", "MM YYYY"],
      ["03/15", "MM/YY"],
      ["15/03", "DD/MM"],
      ["15.5.2024 10.30", "D.M.YYYY H.mm"],
      ["2024 5 6", "YYYY M D"],
      ["May 2024", "MMMM YYYY"],
      ["15 May 2024", "D MMMM YYYY"],
      ["May 15, 2024", "MMMM D, YYYY"],
      ["15-May-24", "D-MMMM-YY"],
      ["Mon 3 May", "ddd D MMMM"],
      ["Mon, 15 Jan 2024 10:00:00 GMT", "ddd, D MMM YYYY H:mm:ss [GMT]"],
      ["May 5", "MMMM D"],
      ["1st", "Do"],
      ["Jan 22nd, 2024", "MMM Do, YYYY"],
    ]) {
      expect([input, yuga.parseFormat(input, { preferredOrder: "MDY" })]).toEqual([input, format]);
    }
  });

  it("should guess times, meridiems and offsets", () => {
    for (const [input, format] of <[string, string][]>[
      ["10:20", "H:mm"],
      ["09:20", "HH:mm"],
      ["10:20:30", "H:mm:ss"],
      ["10:20:30.5", "HH:mm:ss.S"],
      ["10:20:30.12", "HH:mm:ss.SS"],
      ["10:20:30.123", "HH:mm:ss.SSS"],
      ["2024-05-15T10:20:30.123Z", "YYYY-MM-DDTHH:mm:ss.SSSZ"],
      ["2024-05-15T10:20:30.123+0530", "YYYY-MM-DDTHH:mm:ss.SSSZZ"],
      ["2024-05-15 10:20:30 -03:00", "YYYY-MM-DD H:mm:ss Z"],
      ["2024-05-15 10:20 +0530", "YYYY-MM-DD H:mm ZZ"],
      ["2024-05-15 10:20 -2018", "YYYY-MM-DD H:mm -YYYY"],
      ["Mar-2018", "MMM-YYYY"],
      ["12:30 PM", "h:mm A"],
      ["12:30 pm", "h:mm a"],
      ["9 pm", "h a"],
      ["09 PM", "hh A"],
      ["9:20pm+0100", "h:mmaZZ"],
      ["12:30 pmx", "H:mm [pmx]"],
      ["Thursday 23:20 CEST+0200", "dddd H:mm [CEST]ZZ"],
      ["1:30 am Monday", "h:mm a dddd"],
      ["Aug 11 2015 11:20p", "MMM D YYYY H:mm[p]"],
      ["10:20 2024-05-15", "H:mm YYYY-MM-DD"],
      // NOTE: A sign of a number, not an offset.
      ["May 2024-0300", "MMMM YYYY-YYYY"],
    ]) {
      expect([input, yuga.parseFormat(input)]).toEqual([input, format]);
    }
  });

  it("should place the numbers left by what is known", () => {
    for (const [input, format] of <[string, string][]>[
      // NOTE: An hour after a date, with the sizes of an hour.
      ["03/04/18 23", "MM/DD/YY H"],
      ["03/04/18 00", "MM/DD/YY HH"],
      ["Mar 4, 2012 9", "MMM D, YYYY H"],
      ["Mar 4, 2012 09", "MMM D, YYYY HH"],
      // NOTE: The day before or after the name, the year after.
      ["4 Mar 18", "D MMM YY"],
      ["Mar 4 12", "MMM D YY"],
      ["Mar 04 2012", "MMM DD YYYY"],
      ["Mar 18", "MMM YY"],
      ["Mar 4", "MMM D"],
      ["Mar 4th 18", "MMM Do YY"],
      ["Mar 2018 23", "MMM YYYY H"],
      ["Mar '18 4", "MMM 'YY D"],
      ["4 Mar 05 6", "D MMM YY H"],
      ["Mar 4 05 6", "MMM D YY H"],
      // NOTE: Without a name or a full date, a year and the month.
      ["2024 5", "YYYY M"],
      ["05 2024 23", "MM YYYY H"],
      ["1 2 3", "M D H"],
      ["Thursday 23", "dddd H"],
      ["2024 5 6 7", "YYYY M D 7"],
    ]) {
      const guess = yuga.parseFormat(input, { preferredOrder: "MDY" });

      expect([input, guess]).toEqual([input, format]);
    }
  });

  it("should follow the preferred order for dates that could be any", () => {
    for (const [input, preferredOrder, format] of <[string, "MDY" | "DMY" | "YMD", string][]>[
      ["03/04/2024", "MDY", "MM/DD/YYYY"],
      ["03/04/2024", "DMY", "DD/MM/YYYY"],
      ["03/04/2024", "YMD", "DD/MM/YYYY"],
      ["03/04/24", "YMD", "YY/MM/DD"],
      ["03/04/24", "MDY", "MM/DD/YY"],
      ["03/04/24", "DMY", "DD/MM/YY"],
      ["03/04", "MDY", "MM/DD"],
      ["03/04", "DMY", "DD/MM"],
      ["3-4-2024", "MDY", "M-D-YYYY"],
      ["3-4-2024", "DMY", "D-M-YYYY"],
      ["31/04/2024", "MDY", "DD/MM/YYYY"],
      ["04/31/2024", "DMY", "MM/DD/YYYY"],
      ["2024/04/05", "DMY", "YYYY/MM/DD"],
    ]) {
      expect([input, preferredOrder, yuga.parseFormat(input, { preferredOrder })]).toEqual([
        input,
        preferredOrder,
        format,
      ]);
    }
  });

  it("should follow the order of the locale by default", () => {
    for (const [locale, format] of [
      ["en-US", "MM/DD/YYYY"],
      ["en", "MM/DD/YYYY"],
      ["en-GB", "DD/MM/YYYY"],
      ["fr", "DD/MM/YYYY"],
      ["de", "DD/MM/YYYY"],
      ["ja", "DD/MM/YYYY"],
    ]) {
      expect([locale, yuga.parseFormat("03/04/2024", { locale })]).toEqual([locale, format]);
    }

    expect(yuga.parseFormat("03/04/24", { locale: "ja" })).toBe("YY/MM/DD");
    expect(yuga.parseFormat("03/04/24", { locale: "en-GB" })).toBe("DD/MM/YY");
    expect(yuga.parseFormat("03-04", { locale: "en-GB" })).toBe("DD-MM");
    expect(yuga.parseFormat("03-04", { locale: "ja" })).toBe("MM-DD");
  });

  it("should read the names of the locale", () => {
    for (const [input, locale, format] of <[string, string, string][]>[
      ["15 janvier 2024 à 14:30", "fr", "D MMMM YYYY [à] H:mm"],
      ["lundi 15 janv. 2024", "fr", "dddd D MMM YYYY"],
      ["Montag, 15. Mai 2024 um 9:05", "de", "dddd, D. MMMM YYYY [um] H:mm"],
      ["15 мая 2024 г.", "ru", "D MMMM YYYY [г]."],
      ["понедельник, 15 мая 2024", "ru", "dddd, D MMMM YYYY"],
      ["15. května 2024", "cs", "D. MMMM YYYY"],
      ["15 de mayo de 2024", "es", "D [de] MMMM [de] YYYY"],
      ["2024年5月15日", "ja", "YYYY[年]M[月]D[日]"],
      ["2024/05/15 9:20 午後", "ja", "YYYY/MM/DD h:mm A"],
      ["2024/05/15 午後9:20", "ja", "YYYY/MM/DD Ah:mm"],
      ["9:20 م", "ar-u-nu-latn", "h:mm A"],
      ["12:30 p. m.", "es", "h:mm a"],
      ["יום שני, 15 ינואר 2024", "he", "dddd, D MMMM YYYY"],
      ["15 janvier 2024", "FR", "D MMMM YYYY"],
      // NOTE: A month's name wins over a weekday's (Spanish "mar").
      ["mar, 5 mar 2024", "es", "MMM, D MMM YYYY"],
    ]) {
      expect([input, yuga.parseFormat(input, { locale })]).toEqual([input, format]);
    }

    expect(yuga.parseFormat("15 January 2024")).toBe("D MMMM YYYY");
    expect(yuga.parseFormat("15 janvier 2024")).toBeNull();
    // NOTE: A locale that is not one is the global one.
    expect(yuga.parseFormat("15 January 2024", { locale: "not a locale" })).toBe("D MMMM YYYY");
  });

  it("should read the names of a defined locale", () => {
    const object: yugaType.Locale = {
      name: "x-test",
      months: [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
      ],
      weekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      ordinal: (number) => `${number}.`,
      meridiem: (hour) => (hour < 12 ? "morning" : "evening"),
    };
    const locale = "x-test";

    yuga.define({ locales: { [locale]: object } });
    expect(yuga.parseFormat("Monday February 5. 2024 3:04 evening", { locale })).toBe(
      "dddd MMMM D. YYYY h:mm a"
    );
    // NOTE: Without short names the first letters of the long ones are read.
    expect(yuga.parseFormat("Mon Feb 5 2024", { locale })).toBe("ddd MMM D YYYY");
    expect(yuga.parseFormat("Mo Feb 5 2024", { locale })).toBe("dd MMM D YYYY");
    // NOTE: A locale `Intl` can't build keeps `MDY`.
    expect(yuga.parseFormat("03/04/2024", { locale })).toBe("MM/DD/YYYY");
  });

  it("should read the names used in a date", () => {
    expect(yuga.parseFormat("28 maja 2024", { locale: "pl" })).toBe("D MMMM YYYY");
    expect(yuga.parseFormat("28 мая 2024", { locale: "ru" })).toBe("D MMMM YYYY");
    expect(yuga.parseFormat("май 2024", { locale: "ru" })).toBe("MMMM YYYY");
    // NOTE: A short name the same as the long one of a locale with names in a date reads as the
    // long one (Polish "maj", `MMM` writes "maja" after a day), the month is the same.
    expect(yuga.parseFormat("28 maj 2024", { locale: "pl" })).toBe("D MMMM YYYY");
  });

  it("should use the factory's default locale", async () => {
    const fr = await yuga.locale("fr");

    expect(fr.parseFormat("15 janvier 2024")).toBe("D MMMM YYYY");
    expect(fr.parseFormat("15 janvier 2024", { locale: "en" })).toBeNull();
  });

  it("should keep the text around the date as literals", () => {
    for (const [input, format, locale] of <[string, string, string?][]>[
      ["[2024-01-15 10:30:00] ERROR", "[[]YYYY-MM-DD H:mm:ss] [ERROR]"],
      ["a[]b 2024-01-15", "[a][[]][b] YYYY-MM-DD"],
      ["14h30", "H[h]mm", "fr"],
      ["12h05", "H[h]mm", "fr"],
      ["3月15", "M[月]D", "ja"],
      ["2024-01-15 14 30", "YYYY-MM-DD H mm"],
      ["2024-01-15 14 05 09", "YYYY-MM-DD H mm ss"],
      ["2024-01-15 1 2 3 4", "YYYY-MM-DD H m s 4"],
      ["15 janvier 2024 14h30", "D MMMM YYYY H[h]mm", "fr"],
      ["2024-01-15 20241399 10", "YYYY-MM-DD 20241399 H"],
      ["24/05/06", "YY/MM/DD", "ja"],
      ["06th March 2024", "DD[th] MMMM YYYY"],
      ["6th March 2024", "Do MMMM YYYY"],
      ["We meet on 2024-01-15 at 10:30", "[We] [meet] [on] YYYY-MM-DD [at] H:mm"],
      ["Sun is up at 2024-01-15", "[Sun] [is] [up] [at] YYYY-MM-DD"],
      ["Sun 2024-01-15", "ddd YYYY-MM-DD"],
      ["2024-01-15 Mon", "YYYY-MM-DD ddd"],
      ["Wed, Jan 7", "ddd, MMM D"],
      ["Fr 2024-01-15", "dd YYYY-MM-DD"],
      ["12:30 p. m.", "h:mm a", "es"],
      ["12:30 p. m.", "h:mm a", "es"],
      ["12:30 pm", "h:mm a"],
      ["-1397418578", "X"],
      ["-1318781876406", "x"],
    ]) {
      expect([input, yuga.parseFormat(input, { locale, preferredOrder: undefined })]).toEqual([
        input,
        format,
      ]);
    }

    expect(yuga.parseFormat("24/05/06", { preferredOrder: "YMD" })).toBe("YY/MM/DD");
    expect(yuga.parseFormat("24/05/06", { preferredOrder: "DMY" })).toBe("DD/MM/YY");
    expect(yuga.parseFormat("24/05/06", { preferredOrder: "MDY" })).toBe("DD/MM/YY");
    expect(yuga.parseFormat("31/13/06", { preferredOrder: "YMD" })).toBe("DD/MM/YY");
  });

  it("should ignore text around the date", () => {
    expect(yuga.parseFormat("Posted on 15 May 2024 by me")).toBe(
      "[Posted] [on] D MMMM YYYY [by] [me]"
    );
  });
});

/**
 * Date templates with the order of their numbers and the unit they write to. The ones with names
 * need a locale whose names are words (not Japanese "5月", or Spanish "mar" that is a month and a
 * weekday).
 */
const NUMERIC_DATES = <const>[
  ["YYYY-MM-DD", "YMD", "day"],
  ["YYYY/M/D", "YMD", "day"],
  ["YYYYMMDD", "YMD", "day"],
  ["DD/MM/YYYY", "DMY", "day"],
  ["D.M.YYYY", "DMY", "day"],
  ["DD.MM.YY", "DMY", "day"],
  ["MM/DD/YYYY", "MDY", "day"],
  ["M-D-YYYY", "MDY", "day"],
];
const NAME_DATES = <const>[
  ["dddd, D MMMM YYYY", "DMY", "day"],
  ["ddd D MMM YYYY", "DMY", "day"],
  ["MMM D, YYYY", "MDY", "day"],
  ["DD-MMM-YYYY", "DMY", "day"],
  ["MMMM YYYY", "MDY", "month"],
];
const TIME_TEMPLATES = <const>[
  ["", "day"],
  ["HH:mm", "minute"],
  ["H:mm:ss", "second"],
  ["HH:mm:ss.SSS", "millisecond"],
  ["h:mm a", "minute"],
  ["hh:mm:ss A", "second"],
  ["HH:mm:ssZ", "second"],
  ["HH:mm ZZ", "minute"],
];
const WORD_LOCALES = fc.constantFrom("en-US", "fr", "de", "en-GB", "ru", "cs", "uk", "he");

const roundTrip = (
  wall: arb.WallClock,
  [date, preferredOrder, dateUnit]: readonly [string, "MDY" | "DMY" | "YMD", string],
  [time, timeUnit]: readonly [string, string],
  joiner: string,
  locale: string
) => {
  // NOTE: A month and a year has no day for the time.
  fc.pre(!time || dateUnit !== "month");

  const instance = yuga.utc(Date.UTC(...wall)).locale(locale);
  const text = instance.format(time ? `${date}${joiner}${time}` : date);
  const guess = yuga.parseFormat(text, { locale, preferredOrder });
  const read = yuga.utc(text, guess!, locale);

  // NOTE: The same moment, to the unit the template writes.
  expect([text, guess, read.valueOf()]).toEqual([
    text,
    guess,
    instance.startOf(<"day">(time ? timeUnit : dateUnit)).valueOf(),
  ]);
  expect(read.format(guess!)).toBe(text);
};

describe("round trip", () => {
  test.prop(
    [
      arb.wallClock(),
      fc.constantFrom(...NUMERIC_DATES),
      fc.constantFrom(...TIME_TEMPLATES),
      fc.constantFrom(" ", ", ", "T"),
      arb.locale,
    ],
    { numRuns: 1000 }
  )("should read back the numbers of a date format writes", roundTrip);

  test.prop(
    [
      arb.wallClock(),
      fc.constantFrom(...NAME_DATES),
      fc.constantFrom(...TIME_TEMPLATES),
      fc.constantFrom(" ", ", "),
      WORD_LOCALES,
    ],
    { numRuns: 1000 }
  )("should read back the names of a date format writes", roundTrip);
});

describe("parseFormat clock fields and preferredOrder", () => {
  it("should ignore a preferredOrder other than MDY, DMY or YMD", () => {
    for (const preferredOrder of <never[]>["foo", "", "mdy", "YDM"]) {
      for (const text of ["03/04/05", "03/04", "03/04/2024", "15 2024"]) {
        expect(yuga.parseFormat(text, { preferredOrder })).toBe(yuga.parseFormat(text));
      }
    }
    expect(yuga.parseFormat("03/04/05", { preferredOrder: <"MDY">"foo" })).toBe("MM/DD/YY");
    expect(yuga.parseFormat("03/04", { preferredOrder: <"MDY">"foo" })).toBe("MM/DD");
  });

  it("should place a number after an explicit time as the next clock field", () => {
    const cases: [string, string][] = [
      ["2024-01-15 10:20 30", "YYYY-MM-DD H:mm ss"],
      ["2024-01-15 10:20:30 45", "YYYY-MM-DD H:mm:ss 45"],
      ["February 6th, 2014 9.20 00", "MMMM Do, YYYY H.mm ss"],
      ["May 4 2024 9.20 15", "MMMM D YYYY H.mm ss"],
    ];

    for (const [text, expected] of cases) {
      const format = yuga.parseFormat(text)!;
      expect(format).toBe(expected);
      const date = yuga.utc(text, format);
      expect(date.isValid()).toBe(true);
      expect(date.format(format)).toBe(text);
    }
    expect(yuga.utc("2024-01-15 10:20 30", "YYYY-MM-DD H:mm ss").toISOString()).toBe(
      "2024-01-15T10:20:30.000Z"
    );
    expect(yuga.utc("2024-01-15 10:20:30 45", "YYYY-MM-DD H:mm:ss 45").toISOString()).toBe(
      "2024-01-15T10:20:30.000Z"
    );
    expect(yuga.parseFormat("10:20 11 12")).toBe("H:mm ss 12");
  });
});

describe("parseFormat mutation gaps", () => {
  const object: yugaType.Locale = {
    name: "x-gaps",
    months: [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ],
    weekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    ordinal: (number) => `${number}.`,
  };

  /**
   * Defines the locale (with the parts of `override` over it) under a name of its own.
   */
  const define = (name: string, override?: Partial<yugaType.Locale>): string => {
    yuga.define({ locales: { [name]: { ...object, name, ...override } } });

    return name;
  };

  it("should read an epoch and an 8-digit date only between non-digits", () => {
    expect(yuga.parseFormat("a1397418578")).toBe("[a]X");
    expect(yuga.parseFormat("1434575583 9:20pm")).toBe("X h:mma");
    expect(yuga.parseFormat("x 20240515")).toBe("[x] YYYYMMDD");
  });

  it("should read a dotted time after a month name", () => {
    expect(yuga.parseFormat("May 9.20")).toBe("MMMM H.mm");
    expect(yuga.parseFormat("May 10.20")).toBe("MMMM H.mm");
    expect(yuga.parseFormat("May 9.20 x")).toBe("MMMM H.mm [x]");
    expect(yuga.parseFormat("May 9.20 +0100")).toBe("MMMM H.mm ZZ");
  });

  it("should read an offset only as one", () => {
    expect(yuga.parseFormat("10:20 +1000")).toBe("H:mm ZZ");
    expect(yuga.parseFormat("10:20 +0100 x")).toBe("H:mm ZZ [x]");
  });

  it("should read the year of a YMD date with a short month and a long day", () => {
    expect(yuga.parseFormat("2024-5-15")).toBe("YYYY-M-D");
    expect(yuga.parseFormat("12/0/2024", { preferredOrder: "MDY" })).toBe("MM/D/YYYY");
  });

  it("should use the Gregorian calendar for the order of a locale", () => {
    expect(yuga.parseFormat("03/04/2024", { locale: "fa-AF" })).toBe("MM/DD/YYYY");
  });

  it("should add no names for a missing list", () => {
    expect(yuga.parseFormat("Stryker was here")).toBeNull();
  });

  it("should read a weekday name by its first letters near a number", () => {
    const locale = define("x-gaps-weekdays");

    expect(yuga.parseFormat("x Mo", { locale })).toBeNull();
    expect(yuga.parseFormat("5 x Mo", { locale })).toBe("H [x] [Mo]");
    expect(yuga.parseFormat("2024 , Mo", { locale })).toBe("YYYY , dd");
  });

  it("should read a mixed-case meridiem", () => {
    expect(yuga.parseFormat("9:20 Pm")).toBe("h:mm A");
  });

  it("should read the order of 3 numbers by their sizes", () => {
    expect(yuga.parseFormat("99/05/06", { preferredOrder: "MDY" })).toBe("YY/MM/DD");
    expect(yuga.parseFormat("0012/05/06", { preferredOrder: "MDY" })).toBe("YYYY/MM/DD");
    expect(yuga.parseFormat("03/04/32", { preferredOrder: "YMD" })).toBe("DD/MM/YY");
    expect(yuga.parseFormat("03/04/024", { preferredOrder: "YMD" })).toBe("DD/MM/YYYY");
  });

  it("should read the order of 2 numbers by their sizes", () => {
    expect(yuga.parseFormat("13/15", { preferredOrder: "MDY" })).toBe("DD/MM");
    expect(yuga.parseFormat("12/05", { preferredOrder: "MDY" })).toBe("MM/DD");
  });

  it("should read 8 digits as a date only within the bounds", () => {
    for (const input of ["20240015", "20240100", "20240132"]) {
      expect(yuga.parseFormat(input)).toBeNull();
    }
    expect(yuga.parseFormat("20240515 May 5")).toBe("YYYYMMDD MMMM H");
  });

  it("should read two times in a row", () => {
    expect(yuga.parseFormat("10:20 11:30")).toBe("H:mm H:mm");
  });

  it("should remove the brackets of an ordinal", () => {
    const outer = define("x-gaps-outer", { ordinal: (n) => `[${n}th]` });
    const inner = define("x-gaps-inner", { ordinal: (n) => `${n}[th]` });
    const split = define("x-gaps-split", { ordinal: (n) => `[${n}]th` });

    expect(yuga.parseFormat("6th May", { locale: outer })).toBe("Do MMMM");
    expect(yuga.parseFormat("6th May", { locale: inner })).toBe("D[th] MMMM");
    expect(yuga.parseFormat("6th May", { locale: split })).toBe("D[th] MMMM");
  });

  it("should not read a number of 3 digits as a year, day, hour or meridiem hour", () => {
    expect(yuga.parseFormat("May '123")).toBe("MMMM '123");
    expect(yuga.parseFormat("101st May")).toBe("101[st] MMMM");
    expect(yuga.parseFormat("123 pm")).toBeNull();
    expect(yuga.parseFormat("2024-01-15 123")).toBe("YYYY-MM-DD 123");
  });

  it("should read the first of two month names", () => {
    expect(yuga.parseFormat("May 15 June")).toBe("MMMM YY MMMM");
  });

  it("should read a meridiem name only before a number", () => {
    expect(yuga.parseFormat("pm-9:20")).toBe("[pm]-H:mm");
    expect(yuga.parseFormat("2024 pm")).toBe("YYYY [pm]");
  });

  it("should read the numbers after a month name and a day as a clock", () => {
    expect(yuga.parseFormat("May 4 1 2 3")).toBe("MMMM D H m s");
  });

  it("should read a 12 next to a year not at the start", () => {
    expect(yuga.parseFormat("x 12 2024")).toBe("[x] M YYYY");
  });
});

describe("long text", () => {
  const filler = "see you there, ".repeat(400);
  const literals = "[see] [you] [there], ".repeat(400);

  it("should read a date at the start", () => {
    expect(yuga.parseFormat(`Thursday, February 6th, 2014 9:20pm ${filler}`)).toBe(
      `dddd, MMMM Do, YYYY h:mma ${literals}`
    );
  });

  it("should read a date in the middle", () => {
    expect(yuga.parseFormat(`${filler}February 6th, 2014 ${filler}`)).toBe(
      `${literals}MMMM Do, YYYY ${literals}`
    );
  });

  it("should read a date at the end", () => {
    expect(yuga.parseFormat(`${filler}Thu 6 Feb 2014`)).toBe(`${literals}ddd D MMM YYYY`);
  });

  it("should read a short weekday next to a number past many separators", () => {
    const gap = ", ".repeat(400);

    expect(yuga.parseFormat(`6${gap}we`)).toBe(`H${gap}dd`);
  });

  // cspell:ignore ΟΔΟΣ
  it("should lower the case of a Greek name by the letter past a long run of dots", () => {
    const months = "ΟΔΟΣ Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
    const weekdays = "Sun Mon Tue Wed Thu Fri Sat".split(" ");

    yuga.define({ locales: { "x-sigma": { name: "x-sigma", months, weekdays } } });
    const dots = ".".repeat(400);

    expect([
      yuga.parseFormat(`1 ΟΔΟΣ${dots} 2024`, { locale: "x-sigma" }),
      yuga.parseFormat(`ΟΔΟΣ${dots}α 2024`, { locale: "x-sigma" }),
    ]).toEqual([`D MMMM${dots} YYYY`, `[ΟΔΟΣ]${dots}[α] YYYY`]);
  });
});

describe("names at the edge", () => {
  it("should read a date in a locale without any names", () => {
    yuga.define({
      locales: { "x-empty": { name: "x-empty", months: [], weekdays: [], meridiem: () => "" } },
    });

    expect(yuga.parseFormat("2024-01-01 10:00", { locale: "x-empty" })).toBe("YYYY-MM-DD H:mm");
  });

  it("should keep a word with a letter outside the BMP after a name whole", () => {
    // cspell:ignore May𠮷 Feb𐐨 Wednesday𠮷
    // NOTE: No name of `en` is longer than "Wednesday", the letter is where a name can't reach.
    expect(
      ["May𠮷 2024", "6 Feb𐐨", "Wednesday𠮷 2024"].map((text) => yuga.parseFormat(text))
    ).toEqual(["[May𠮷] YYYY", "H [Feb𐐨]", "[Wednesday𠮷] YYYY"]);
  });
});

describe("a pack's parent in an older ICU", () => {
  it("should read the day and month in the parent's order", () => {
    inOlder(["en-gb"], () => {
      const factory = olderCore
        .with(olderParseFormat)
        .locale("en-GU", [parentPack("en-GB", "en-GU")]);

      expect(factory.parseFormat("05/06/2024", { locale: "en-GU" })).toBe("DD/MM/YYYY");
    });
  });
});

describe("A word between the numbers of a date with no month name", () => {
  it.each(["4 März 2026", "3/4 of 2026", "2026-W14-2", "2014 to 2015", "2026年3月4日"])(
    "gives null for %s",
    (text) => {
      expect(yuga.parseFormat(text)).toBeNull();
    }
  );

  it.each([
    ["es", "15 de mayo de 2024", "D [de] MMMM [de] YYYY"],
    ["ja", "2026年3月4日", "YYYY[年]M[月]D[日]"],
    ["zh-cn", "2026年3月4日", "YYYY[年]M[月]D[日]"],
    ["en", "We meet on 2024-01-15", "[We] [meet] [on] YYYY-MM-DD"],
    ["en", "4 März", "H [März]"],
    ["en", "4 März March 2026", "D [März] MMMM YYYY"],
  ])("keeps the words in %s of %s", (locale, text, format) => {
    expect(yuga.parseFormat(text, { locale })).toBe(format);
  });

  it("keeps the letters of a token in the words of the locale's own LL", () => {
    yuga.with(localizedFormat).define({
      locales: {
        "x-caps": { name: "x-caps", formats: { LL: "D [Day] M [Month] YYYY", ll: "YYYY[Year] D" } },
      },
    });

    expect(yuga.parseFormat("4 Day 3 Month 2026", { locale: "x-caps" })).toBe(
      "M [Day] D [Month] YYYY"
    );
    expect(yuga.parseFormat("2026Year 3/4", { locale: "x-caps" })).not.toBeNull();
  });

  it("knows the words of the locale's own LL", () => {
    yuga
      .with(localizedFormat)
      .define({ locales: { "x-long": { name: "x-long", formats: { LL: "D [dydd] M YYYY" } } } });

    expect(yuga.parseFormat("4 dydd 3 2026", { locale: "x-long" })).toBe("M [dydd] D YYYY");
    expect(yuga.parseFormat("4 März 3 2026", { locale: "x-long" })).toBeNull();
  });
});

describe("The words of a locale's own long and medium dates", () => {
  // NOTE: Chromium has no data for Mongolian, whose words nothing knows then.
  it.each(
    [
      ["ko", "2024년 1월 14일", "YYYY[년] M[월] D[일]"],
      ["mn", "2024 оны 1-р сарын 14", "YYYY [оны] M-[р] [сарын] D"],
    ].filter(([tag]) => Intl.DateTimeFormat.supportedLocalesOf(tag).length)
  )("keeps the words in %s of %s", async (tag, text, format) => {
    await yuga.locale(tag);

    expect(yuga.parseFormat(text, { locale: tag })).toBe(format);
  });

  it("does not count the month name of the date it takes them from", async () => {
    await yuga.locale("he");

    expect(yuga.parseFormat("4 בינואר 2026", { locale: "he" })).toBeNull();
  });
});

describe("the format of a long fraction", () => {
  const nano = valid(base.with(parseFormat));

  it("should have an S for each digit", () => {
    expect(nano.parseFormat("2024-05-15 10:00:00.123456")).toBe("YYYY-MM-DD HH:mm:ss.SSSSSS");
  });
});

describe("Dates whose numbers are followed by 年, 月 and 日", () => {
  const marked = valid(yuga.with(localizedFormat));
  const days = Array.from({ length: 366 }, (_, day) =>
    new Date(Date.UTC(2024, 0, 1 + day)).toISOString().slice(0, 10)
  );

  it.each([
    "zh-CN",
    "zh-TW",
    "zh-HK",
    "zh-MO",
    "zh-Hant-HK",
    "zh-Hans-HK",
    "zh-Hant-MO",
    "ja",
    "ko",
  ])("reads every day of a year back from LL in %s", async (tag) => {
    const local = await marked.locale(tag);
    const wrong = days.filter((day) => {
      const text = local.utc(day).format("LL");
      const format = local.parseFormat(text);

      return format === null || local.utc(text, format).format("YYYY-MM-DD") !== day;
    });

    expect(wrong).toEqual([]);
  });

  it.each([
    ["2024年1月4日", "YYYY[年]M[月]D[日]"],
    ["2024 年 1 月 4 日", "YYYY [年] M [月] D [日]"],
    ["2024年10月11号", "YYYY[年]M[月]D[号]"],
    ["1月4日", "M[月]D[日]"],
    ["24年1月4日", "YY[年]M[月]D[日]"],
    ["2024年1月", "YYYY[年]M[月]"],
    ["4日 09:05", "D[日] HH:mm"],
  ])("reads %s the same in every order", async (text, format) => {
    const local = await marked.locale("zh-HK");

    for (const preferredOrder of ["MDY", "DMY", "YMD"] as const)
      expect(local.parseFormat(text, { preferredOrder })).toBe(format);
  });

  it("keeps the locale's order for dates with slashes", async () => {
    const local = await marked.locale("zh-HK");

    expect(local.parseFormat("4/1/2024")).toBe("D/M/YYYY");
  });
});

describe("A weekday and the marks of the numbers", () => {
  const marked = valid(yuga.with(localizedFormat));
  const days = Array.from({ length: 366 }, (_, day) =>
    new Date(Date.UTC(2024, 0, 1 + day)).toISOString().slice(0, 10)
  );

  it.each(["zh-CN", "zh-TW", "zh-HK", "zh-MO", "zh-Hant-HK", "zh-Hans-HK", "ja", "ko"])(
    "reads every day of a year back from LLLL in %s",
    async (tag) => {
      const local = await marked.locale(tag);
      const wrong = days.filter((day) => {
        const text = local.utc(day).format("LLLL");
        const format = local.parseFormat(text);

        return format === null || local.utc(text, format).format("LLLL") !== text;
      });

      expect(wrong).toEqual([]);
      expect(local.parseFormat(local.utc("2024-01-01").format("LLLL"))).toContain("dddd");
    }
  );

  it.each([
    ["zh-CN", "2024年1月4日星期四", "YYYY[年]M[月]D[日]dddd"],
    ["ja", "2024年1月4日木曜日", "YYYY[年]M[月]D[日]dddd"],
    ["ja", "2024年1月7日日曜日", "YYYY[年]M[月]D[日]dddd"],
    ["ja", "1月4日木", "M[月]D[日]ddd"],
    ["ko", "2024년 1월 4일목요일", "YYYY[년] M[월] D[일]dddd"],
    ["ja", "2024年5月13 月曜日", "YYYY[年]M[月]D dddd"],
    ["ko", "2024년 5월 13 월요일", "YYYY[년] M[월] D dddd"],
    ["ja", "5月13 月", "M[月]D ddd"],
    ["ja", "2024/05/13 月", "YYYY/MM/DD ddd"],
    ["ja", "5/13 月", "M/YY ddd"],
    ["ja", "2024-05-13 09:05 月", "YYYY-MM-DD HH:mm ddd"],
    ["ko", "2024/05/13 월", "YYYY/MM/DD ddd"],
    ["zh-CN", "2024/05/13 日", "YYYY/MM/DD dd"],
  ])("reads in %s %s", async (tag, text, format) => {
    const local = await marked.locale(tag);

    expect(local.parseFormat(text)).toBe(format);
  });
});

describe("A day mark without a month mark", () => {
  it.each([
    ["zh-CN", "2024 3 15号", "YYYY M D[号]"],
    ["ko", "2024 3 15일", "YYYY M D[일]"],
    ["ja", "2024 3 15日", "YYYY M D[日]"],
    ["ja", "3 15日", "M D[日]"],
    ["ja", "2024 3 15日 9 20", "YYYY M D[日] H mm"],
    ["ja", "2024 15日 3", "YYYY D[日] M"],
    ["ja", "1月4日 15时", "M[月]D[日] H[时]"],
    ["ja", "3月 9時", "M[月] H[時]"],
    ["ja", "2024年15日 9時", "YYYY[年]D[日] H[時]"],
    ["zh-CN", "2024年4日 15时", "YYYY[年]D[日] H[时]"],
    ["ja", "2024 15日 9時30分", "YYYY D[日] H[時]mm[分]"],
    ["ja", "9時 15日", "H[時] D[日]"],
    ["zh-CN", "9点 3日", "H[点] D[日]"],
    ["ja", "20 15日", "H D[日]"],
  ])("reads in %s %s", async (tag, text, format) => {
    const local = await yuga.locale(tag);

    expect(local.parseFormat(text)).toBe(format);
  });
});
