import { dateOf, dayNumber } from "@/addons/recurrence/days.js";
import { dayOf, isoOf } from "@/shared/days.js";
import { describe, expect, it } from "vitest";

describe("the day numbers", () => {
  // NOTE: Every day of two 400-year eras around the epoch and the year 0, then samples across
  // Temporal's whole range of dates.
  const days: number[] = [];

  for (let day = -719_528 - 146_097; day <= 146_097; day += 1) days.push(day);
  for (let day = -100_000_001; day <= 100_000_001; day += 9973) days.push(day);

  it("should go back and forth, with recurrence's months from 0 too", () => {
    const mismatches: number[] = [];

    for (const day of days) {
      const [year, month, date] = isoOf(day);
      const zeroBased = dateOf(day);

      // NOTE: The mismatches only, `expect` for every day is slow.
      if (
        dayOf(year, month, date) !== day ||
        zeroBased.join() !== [year, month - 1, date].join() ||
        dayNumber(...zeroBased) !== day
      )
        mismatches.push(day);
    }

    expect(mismatches).toEqual([]);
  });

  it("should be Temporal's dates", () => {
    const epoch = Temporal.PlainDate.from("1970-01-01");

    for (const day of days.filter((_, index) => index % 97 === 0)) {
      const plain = epoch.add({ days: day });

      expect([day, isoOf(day)]).toEqual([day, [plain.year, plain.month, plain.day]]);
      expect([day, dayNumber(plain.year, plain.month - 1, plain.day)]).toEqual([day, day]);
    }
  });

  it("should carry an overflowing month of recurrence's", () => {
    expect(dayNumber(2023, 12, 1)).toBe(dayOf(2024, 1, 1));
    expect(dayNumber(2024, -1, 31)).toBe(dayOf(2023, 12, 31));
  });
});
