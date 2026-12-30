import { yuga as core } from "@/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { describe, expect, it } from "vitest";
import { valid as typedFactory } from "../shared/valid.js";

const yuga = typedFactory(core.with(recurrence));

// NOTE: Every example of RFC 5545 section 3.8.5.3 (Recurrence Rule), in its time zone, with the dates
// it lists. The examples without an end list their first dates, compared with as many.

const zone = "America/New_York";

/**
 * The occurrences of an example (`DTSTART` in New York, 09:00 unless given), as `YYYY-MM-DD HH:mm`
 * in New York, the first `limit` of a rule without an end.
 */
const occurrences = (start: string, rule: string, limit?: number, extra = "") =>
  yuga
    .recurrence(`DTSTART;TZID=${zone}:${start}\nRRULE:${rule}${extra}`)
    .all(limit)
    .map((date) => date.format("YYYY-MM-DD HH:mm"));

/**
 * Days of a month at a time (`days("1997-09", [2, 3], "09:00")`).
 */
const days = (month: string, list: number[], time = "09:00") =>
  list.map((day) => `${month}-${String(day).padStart(2, "0")} ${time}`);

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

describe("RFC 5545 3.8.5.3 examples", () => {
  it("daily for 10 occurrences", () => {
    expect(occurrences("19970902T090000", "FREQ=DAILY;COUNT=10")).toEqual(
      days("1997-09", range(2, 11))
    );
  });

  it("daily until December 24, 1997", () => {
    const result = occurrences("19970902T090000", "FREQ=DAILY;UNTIL=19971224T000000Z");

    expect(result).toHaveLength(113);
    expect(result.slice(0, 2)).toEqual(days("1997-09", [2, 3]));
    expect(result.at(-1)).toBe("1997-12-23 09:00");
  });

  it("every other day, forever", () => {
    expect(occurrences("19970902T090000", "FREQ=DAILY;INTERVAL=2", 18)).toEqual([
      ...days("1997-09", [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30]),
      ...days("1997-10", [2, 4, 6]),
    ]);
  });

  it("every 10 days, 5 occurrences", () => {
    expect(occurrences("19970902T090000", "FREQ=DAILY;INTERVAL=10;COUNT=5")).toEqual([
      ...days("1997-09", [2, 12, 22]),
      ...days("1997-10", [2, 12]),
    ]);
  });

  it("every day in January, for 3 years", () => {
    const expected = ["1998", "1999", "2000"].flatMap((year) => days(`${year}-01`, range(1, 31)));

    expect(
      occurrences(
        "19980101T090000",
        "FREQ=YEARLY;UNTIL=20000131T140000Z;BYMONTH=1;BYDAY=SU,MO,TU,WE,TH,FR,SA"
      )
    ).toEqual(expected);
    expect(occurrences("19980101T090000", "FREQ=DAILY;UNTIL=20000131T140000Z;BYMONTH=1")).toEqual(
      expected
    );
  });

  it("weekly for 10 occurrences", () => {
    expect(occurrences("19970902T090000", "FREQ=WEEKLY;COUNT=10")).toEqual([
      ...days("1997-09", [2, 9, 16, 23, 30]),
      ...days("1997-10", [7, 14, 21, 28]),
      ...days("1997-11", [4]),
    ]);
  });

  it("weekly until December 24, 1997", () => {
    expect(occurrences("19970902T090000", "FREQ=WEEKLY;UNTIL=19971224T000000Z")).toEqual([
      ...days("1997-09", [2, 9, 16, 23, 30]),
      ...days("1997-10", [7, 14, 21, 28]),
      ...days("1997-11", [4, 11, 18, 25]),
      ...days("1997-12", [2, 9, 16, 23]),
    ]);
  });

  it("every other week, forever", () => {
    expect(occurrences("19970902T090000", "FREQ=WEEKLY;INTERVAL=2;WKST=SU", 13)).toEqual([
      ...days("1997-09", [2, 16, 30]),
      ...days("1997-10", [14, 28]),
      ...days("1997-11", [11, 25]),
      ...days("1997-12", [9, 23]),
      ...days("1998-01", [6, 20]),
      ...days("1998-02", [3, 17]),
    ]);
  });

  it("weekly on Tuesday and Thursday for five weeks", () => {
    const expected = [...days("1997-09", [2, 4, 9, 11, 16, 18, 23, 25, 30]), "1997-10-02 09:00"];

    expect(
      occurrences("19970902T090000", "FREQ=WEEKLY;UNTIL=19971007T000000Z;WKST=SU;BYDAY=TU,TH")
    ).toEqual(expected);
    expect(occurrences("19970902T090000", "FREQ=WEEKLY;COUNT=10;WKST=SU;BYDAY=TU,TH")).toEqual(
      expected
    );
  });

  it("every other week on Monday, Wednesday, and Friday until December 24, 1997", () => {
    expect(
      occurrences(
        "19970901T090000",
        "FREQ=WEEKLY;INTERVAL=2;UNTIL=19971224T000000Z;WKST=SU;BYDAY=MO,WE,FR"
      )
    ).toEqual([
      ...days("1997-09", [1, 3, 5, 15, 17, 19, 29]),
      ...days("1997-10", [1, 3, 13, 15, 17, 27, 29, 31]),
      ...days("1997-11", [10, 12, 14, 24, 26, 28]),
      ...days("1997-12", [8, 10, 12, 22]),
    ]);
  });

  it("every other week on Tuesday and Thursday, for 8 occurrences", () => {
    expect(
      occurrences("19970902T090000", "FREQ=WEEKLY;INTERVAL=2;COUNT=8;WKST=SU;BYDAY=TU,TH")
    ).toEqual([...days("1997-09", [2, 4, 16, 18, 30]), ...days("1997-10", [2, 14, 16])]);
  });

  it("monthly on the first Friday for 10 occurrences", () => {
    expect(occurrences("19970905T090000", "FREQ=MONTHLY;COUNT=10;BYDAY=1FR")).toEqual([
      "1997-09-05 09:00",
      "1997-10-03 09:00",
      "1997-11-07 09:00",
      "1997-12-05 09:00",
      "1998-01-02 09:00",
      "1998-02-06 09:00",
      "1998-03-06 09:00",
      "1998-04-03 09:00",
      "1998-05-01 09:00",
      "1998-06-05 09:00",
    ]);
  });

  it("monthly on the first Friday until December 24, 1997", () => {
    expect(occurrences("19970905T090000", "FREQ=MONTHLY;UNTIL=19971224T000000Z;BYDAY=1FR")).toEqual(
      ["1997-09-05 09:00", "1997-10-03 09:00", "1997-11-07 09:00", "1997-12-05 09:00"]
    );
  });

  it("every other month on the first and last Sunday of the month for 10 occurrences", () => {
    expect(
      occurrences("19970907T090000", "FREQ=MONTHLY;INTERVAL=2;COUNT=10;BYDAY=1SU,-1SU")
    ).toEqual([
      ...days("1997-09", [7, 28]),
      ...days("1997-11", [2, 30]),
      ...days("1998-01", [4, 25]),
      ...days("1998-03", [1, 29]),
      ...days("1998-05", [3, 31]),
    ]);
  });

  it("monthly on the second-to-last Monday of the month for 6 months", () => {
    expect(occurrences("19970922T090000", "FREQ=MONTHLY;COUNT=6;BYDAY=-2MO")).toEqual([
      "1997-09-22 09:00",
      "1997-10-20 09:00",
      "1997-11-17 09:00",
      "1997-12-22 09:00",
      "1998-01-19 09:00",
      "1998-02-16 09:00",
    ]);
  });

  it("monthly on the third-to-the-last day of the month, forever", () => {
    expect(occurrences("19970928T090000", "FREQ=MONTHLY;BYMONTHDAY=-3", 6)).toEqual([
      "1997-09-28 09:00",
      "1997-10-29 09:00",
      "1997-11-28 09:00",
      "1997-12-29 09:00",
      "1998-01-29 09:00",
      "1998-02-26 09:00",
    ]);
  });

  it("monthly on the 2nd and 15th of the month for 10 occurrences", () => {
    expect(occurrences("19970902T090000", "FREQ=MONTHLY;COUNT=10;BYMONTHDAY=2,15")).toEqual(
      ["1997-09", "1997-10", "1997-11", "1997-12", "1998-01"].flatMap((month) =>
        days(month, [2, 15])
      )
    );
  });

  it("monthly on the first and last day of the month for 10 occurrences", () => {
    expect(occurrences("19970930T090000", "FREQ=MONTHLY;COUNT=10;BYMONTHDAY=1,-1")).toEqual([
      "1997-09-30 09:00",
      ...days("1997-10", [1, 31]),
      ...days("1997-11", [1, 30]),
      ...days("1997-12", [1, 31]),
      ...days("1998-01", [1, 31]),
      "1998-02-01 09:00",
    ]);
  });

  it("every 18 months on the 10th thru 15th of the month for 10 occurrences", () => {
    expect(
      occurrences(
        "19970910T090000",
        "FREQ=MONTHLY;INTERVAL=18;COUNT=10;BYMONTHDAY=10,11,12,13,14,15"
      )
    ).toEqual([...days("1997-09", range(10, 15)), ...days("1999-03", range(10, 13))]);
  });

  it("every Tuesday, every other month", () => {
    expect(occurrences("19970902T090000", "FREQ=MONTHLY;INTERVAL=2;BYDAY=TU", 18)).toEqual([
      ...days("1997-09", [2, 9, 16, 23, 30]),
      ...days("1997-11", [4, 11, 18, 25]),
      ...days("1998-01", [6, 13, 20, 27]),
      ...days("1998-03", [3, 10, 17, 24, 31]),
    ]);
  });

  it("yearly in June and July for 10 occurrences", () => {
    expect(occurrences("19970610T090000", "FREQ=YEARLY;COUNT=10;BYMONTH=6,7")).toEqual(
      ["1997", "1998", "1999", "2000", "2001"].flatMap((year) => [
        `${year}-06-10 09:00`,
        `${year}-07-10 09:00`,
      ])
    );
  });

  it("every other year on January, February, and March for 10 occurrences", () => {
    expect(occurrences("19970310T090000", "FREQ=YEARLY;INTERVAL=2;COUNT=10;BYMONTH=1,2,3")).toEqual(
      [
        "1997-03-10 09:00",
        ...["1999", "2001", "2003"].flatMap((year) => [
          `${year}-01-10 09:00`,
          `${year}-02-10 09:00`,
          `${year}-03-10 09:00`,
        ]),
      ]
    );
  });

  it("every third year on the 1st, 100th, and 200th day for 10 occurrences", () => {
    expect(
      occurrences("19970101T090000", "FREQ=YEARLY;INTERVAL=3;COUNT=10;BYYEARDAY=1,100,200")
    ).toEqual([
      "1997-01-01 09:00",
      "1997-04-10 09:00",
      "1997-07-19 09:00",
      "2000-01-01 09:00",
      "2000-04-09 09:00",
      "2000-07-18 09:00",
      "2003-01-01 09:00",
      "2003-04-10 09:00",
      "2003-07-19 09:00",
      "2006-01-01 09:00",
    ]);
  });

  it("every 20th Monday of the year, forever", () => {
    expect(occurrences("19970519T090000", "FREQ=YEARLY;BYDAY=20MO", 3)).toEqual([
      "1997-05-19 09:00",
      "1998-05-18 09:00",
      "1999-05-17 09:00",
    ]);
  });

  it("Monday of week number 20, forever", () => {
    expect(occurrences("19970512T090000", "FREQ=YEARLY;BYWEEKNO=20;BYDAY=MO", 3)).toEqual([
      "1997-05-12 09:00",
      "1998-05-11 09:00",
      "1999-05-17 09:00",
    ]);
  });

  it("every Thursday in March, forever", () => {
    expect(occurrences("19970313T090000", "FREQ=YEARLY;BYMONTH=3;BYDAY=TH", 11)).toEqual([
      ...days("1997-03", [13, 20, 27]),
      ...days("1998-03", [5, 12, 19, 26]),
      ...days("1999-03", [4, 11, 18, 25]),
    ]);
  });

  it("every Thursday, but only during June, July, and August, forever", () => {
    expect(occurrences("19970605T090000", "FREQ=YEARLY;BYDAY=TH;BYMONTH=6,7,8", 39)).toEqual([
      ...days("1997-06", [5, 12, 19, 26]),
      ...days("1997-07", [3, 10, 17, 24, 31]),
      ...days("1997-08", [7, 14, 21, 28]),
      ...days("1998-06", [4, 11, 18, 25]),
      ...days("1998-07", [2, 9, 16, 23, 30]),
      ...days("1998-08", [6, 13, 20, 27]),
      ...days("1999-06", [3, 10, 17, 24]),
      ...days("1999-07", [1, 8, 15, 22, 29]),
      ...days("1999-08", [5, 12, 19, 26]),
    ]);
  });

  it("every Friday the 13th, forever", () => {
    expect(
      occurrences(
        "19970902T090000",
        "FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13",
        5,
        `\nEXDATE;TZID=${zone}:19970902T090000`
      )
    ).toEqual([
      "1998-02-13 09:00",
      "1998-03-13 09:00",
      "1998-11-13 09:00",
      "1999-08-13 09:00",
      "2000-10-13 09:00",
    ]);
  });

  it("the first Saturday that follows the first Sunday of the month, forever", () => {
    expect(
      occurrences("19970913T090000", "FREQ=MONTHLY;BYDAY=SA;BYMONTHDAY=7,8,9,10,11,12,13", 10)
    ).toEqual([
      "1997-09-13 09:00",
      "1997-10-11 09:00",
      "1997-11-08 09:00",
      "1997-12-13 09:00",
      "1998-01-10 09:00",
      "1998-02-07 09:00",
      "1998-03-07 09:00",
      "1998-04-11 09:00",
      "1998-05-09 09:00",
      "1998-06-13 09:00",
    ]);
  });

  it("every 4 years, the first Tuesday after a Monday in November (U.S. Presidential Election day)", () => {
    expect(
      occurrences(
        "19961105T090000",
        "FREQ=YEARLY;INTERVAL=4;BYMONTH=11;BYDAY=TU;BYMONTHDAY=2,3,4,5,6,7,8",
        3
      )
    ).toEqual(["1996-11-05 09:00", "2000-11-07 09:00", "2004-11-02 09:00"]);
  });

  it("the third instance into the month of one of Tuesday, Wednesday, or Thursday, for the next 3 months", () => {
    expect(
      occurrences("19970904T090000", "FREQ=MONTHLY;COUNT=3;BYDAY=TU,WE,TH;BYSETPOS=3")
    ).toEqual(["1997-09-04 09:00", "1997-10-07 09:00", "1997-11-06 09:00"]);
  });

  it("the second-to-last weekday of the month", () => {
    expect(
      occurrences("19970929T090000", "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-2", 7)
    ).toEqual([
      "1997-09-29 09:00",
      "1997-10-30 09:00",
      "1997-11-27 09:00",
      "1997-12-30 09:00",
      "1998-01-29 09:00",
      "1998-02-26 09:00",
      "1998-03-30 09:00",
    ]);
  });

  it("every 3 hours from 9:00 AM to 5:00 PM on a specific day", () => {
    // NOTE: The RFC lists 15:00 too, but `UNTIL=19970902T170000Z` is 13:00 in New York (EDT), a
    // known erratum of the example.
    expect(occurrences("19970902T090000", "FREQ=HOURLY;INTERVAL=3;UNTIL=19970902T170000Z")).toEqual(
      ["1997-09-02 09:00", "1997-09-02 12:00"]
    );
    expect(occurrences("19970902T090000", "FREQ=HOURLY;INTERVAL=3;UNTIL=19970902T210000Z")).toEqual(
      ["1997-09-02 09:00", "1997-09-02 12:00", "1997-09-02 15:00"]
    );
  });

  it("every 15 minutes for 6 occurrences", () => {
    expect(occurrences("19970902T090000", "FREQ=MINUTELY;INTERVAL=15;COUNT=6")).toEqual(
      ["09:00", "09:15", "09:30", "09:45", "10:00", "10:15"].map((time) => `1997-09-02 ${time}`)
    );
  });

  it("every hour and a half for 4 occurrences", () => {
    expect(occurrences("19970902T090000", "FREQ=MINUTELY;INTERVAL=90;COUNT=4")).toEqual(
      ["09:00", "10:30", "12:00", "13:30"].map((time) => `1997-09-02 ${time}`)
    );
  });

  it("every 20 minutes from 9:00 AM to 4:40 PM every day", () => {
    const times = range(9, 16).flatMap((hour) =>
      ["00", "20", "40"].map((minute) => `${String(hour).padStart(2, "0")}:${minute}`)
    );
    const expected = ["1997-09-02", "1997-09-03"].flatMap((day) =>
      times.map((time) => `${day} ${time}`)
    );

    expect(
      occurrences(
        "19970902T090000",
        "FREQ=DAILY;BYHOUR=9,10,11,12,13,14,15,16;BYMINUTE=0,20,40",
        48
      )
    ).toEqual(expected);
    expect(
      occurrences("19970902T090000", "FREQ=MINUTELY;INTERVAL=20;BYHOUR=9,10,11,12,13,14,15,16", 48)
    ).toEqual(expected);
  });

  it("an example where the days generated makes a difference because of WKST", () => {
    expect(
      occurrences("19970805T090000", "FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO")
    ).toEqual(days("1997-08", [5, 10, 19, 24]));
    expect(
      occurrences("19970805T090000", "FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU")
    ).toEqual(days("1997-08", [5, 17, 19, 31]));
  });

  it("an example where an invalid date (i.e., February 30) is ignored", () => {
    expect(occurrences("20070115T090000", "FREQ=MONTHLY;BYMONTHDAY=15,30;COUNT=5")).toEqual([
      ...days("2007-01", [15, 30]),
      "2007-02-15 09:00",
      ...days("2007-03", [15, 30]),
    ]);
  });
});
