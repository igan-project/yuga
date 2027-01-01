import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * The iso addon adds no members to the types: the entry is its id, for a `when`.
     */
    export interface AddonKinds<Ids extends string> {
      iso: {};
    }
  }
}

/**
 * An ISO 8601 week date (`2024-W20-3`, `2024W203`, `2024-W20` is the Monday) or ordinal date
 * (`2024-136`, `2024136`), and the rest of the string: a time, an offset, annotations.
 */
const DATE = /^(\d{4})(-?)(?:W(\d\d)(?:\2([1-7]))?|(\d{3}))([T [].*)?$/i;

/**
 * ISO 8601 and RFC 9557 (Temporal's `toString`), extended or basic: a date (the year is 4 digits,
 * or a sign and 6), a time with a `.` or `,` fraction, an offset (`Z`, `+02`, `+0200`, `+02:00`,
 * `+05:30:15`), then a time zone annotation and other annotations (`[Europe/Paris][u-ca=iso8601]`).
 * Every field is range-checked, so other strings never reach Temporal.
 *
 * NOTE: Groups: 1 and 2 are the separators of the date and the time (each the same throughout), 3
 * the offset (`Z` included), 4 the time zone annotation, 5 the other annotations. An annotation's
 * name doesn't start with `!` (the critical flag) and has no `[`, so each annotation matches one
 * way and a string that fails doesn't backtrack exponentially (code scanning alert 8).
 */
const ISO =
  /^(?:[+-]\d\d)?\d{4}(?:(-?)(?:0[1-9]|1[0-2])(?:\1(?:0[1-9]|[12]\d|3[01]))?)?(?:[T ](?:[01]\d|2[0-3])(?:(:?)[0-5]\d(?:\2(?:[0-5]\d|60)(?:[.,]\d+)?)?)?(Z|[+-](?:[01]\d|2[0-3])(?::?[0-5]\d(?::?[0-5]\d)?)?)?)?(?:\[!?([^\]=![][^\]=[]*)])?((?:\[!?[^\]=![][^\]=[]*=[^\][]+])*)$/i;

/**
 * A week or ordinal date string as a calendar date (`"2024-W20-3T10:20"` is `"2024-05-15T10:20"`),
 * `undefined` when the date doesn't exist (week 53 of a year with 52, day 366 of a common year).
 * Other strings are returned as they are.
 */
const calendar = (input: string): string | undefined => {
  const match = DATE.exec(input);

  if (!match) return input;

  const [, y, , week, weekday = 1, ordinal, rest = ""] = match;
  const year = +y!;
  // NOTE: perf, a `Date` in UTC rather than Temporal (150 ns an object), `setUTCFullYear` has the
  // years 0-99. A day of January (overflowing) and whether it is in the year.
  const date = new Date(0);
  const at = (days: number) => (date.setUTCFullYear(year, 0, days), date.getUTCFullYear() === year);

  at(4);

  // NOTE: Week 1 is the week of January 4th, weeks start on Monday (day 1, Sunday is 7). The
  // Monday of the week as a day of January, a week is of its year when its Thursday is.
  const monday = 5 - (date.getUTCDay() || 7) + (+week! - 1) * 7;
  const exists = week ? at(monday + 3) : +ordinal! > 0 && at(+ordinal!);

  if (week) at(monday + +weekday - 1);

  // NOTE: Temporal's date string (6 digits and a sign outside of the years 0-9999).
  return exists ? `${date.toISOString().split("T")[0]}${rest}` : undefined;
};

/**
 * Reads the ISO 8601 and RFC 9557 strings core doesn't (`yuga()` keeps reading the rest the same):
 *
 * - The basic format (`20240515T102030+0200`), hour-only offsets (`+02`), offsets with seconds
 *   (`+05:30:15`) and comma fractions (`10:20:30,5`).
 * - Week dates (`2024-W20-3`) and ordinal dates (`2024-136`), in the instance's time zone like
 *   `2024-05-15`.
 *
 * NOTE: Core reads every string first (Temporal's `toString` too, with its annotations) and gives
 * this addon the ones it can't (`parseString`). Week and ordinal dates become calendar dates that
 * core reads, the other strings that `ISO` matches are read by Temporal (`Instant`, or a
 * `PlainDateTime` that core reads in the instance's time zone). Strings it doesn't match are left
 * to the hooks set before it (`lenient-parse`'s `Date`), otherwise invalid.
 */
export const iso: Addon<undefined, "iso"> = defineAddon<undefined, "iso">({
  id: "iso",
  install({ yuga: { $ } }) {
    // NOTE: Added with `hook`, on top of the hooks of other addons: a string that isn't ISO 8601
    // (or has no annotation) is left to the one set before, a date that doesn't exist is invalid.
    $.hook(
      "parseString",
      (previous) =>
        function (this: yugaType.Utils, input, config, timeZone) {
          const date = calendar(input);

          if (date === undefined) return NaN;

          const match = ISO.exec(date);

          // NOTE: Another calendar needs `yugajs/addons/chronology`, which reads its name. Before a
          // week date is read as a calendar date, the reason is left on this config.
          if (match && !this.calendar.chronology && /u-ca=(?!iso8601])/i.test(match[5]!)) {
            (<{ $n?: number }>config).$n = -3;

            return NaN;
          }

          if (date !== input) return this.parse({ ...config, parsable: date }, timeZone);
          if (!match) return previous?.(input, config, timeZone);

          // NOTE: Outside the `try`: without `Temporal` it throws, it doesn't give an invalid date.
          const { Instant, PlainDateTime } = Temporal;

          try {
            // NOTE: Core reads the ones with a time zone, what gets here with one is one it refused.
            return match[4]
              ? NaN
              : match[3]
                ? // NOTE: The offset as written, see `yuga.$.offset`.
                  ((this.offset = match[3]), Instant.from(input).epochMilliseconds)
                : // NOTE: Normalized (basic format, a `,` fraction, annotations) for core's wall-clock
                  // regex, which reads it in the instance's time zone. 3 digits, it reads `.5` as 5 ms.
                  // Without the calendar, `chronology` reads its name from the config's own text.
                  this.parse(
                    {
                      ...config,
                      parsable: PlainDateTime.from(input).toString({
                        calendarName: "never",
                        fractionalSecondDigits: 3,
                      }),
                    },
                    timeZone
                  );
          } catch {
            // NOTE: An unknown time zone, or an offset it doesn't have.
            return NaN;
          }
        }
    );
  },
});
