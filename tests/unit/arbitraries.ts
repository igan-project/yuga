import * as fc from "fast-check";

/**
 * The shared fast-check arbitraries of the properties (`test.prop`, see `setup.ts` for the seed).
 * Each one is weighted (`fc.oneof`) so the edge cases come up often: month ends, the early-morning
 * hours DST changes happen in, and the edges of the range of dates.
 */

/**
 * The edges of the range of dates (`new Date(8.64e15)`): the first and last valid epochs, and a
 * millisecond inside them.
 */
export const edge: fc.Arbitrary<number> = fc.constantFrom(
  -8.64e15,
  -8.64e15 + 1,
  8.64e15 - 1,
  8.64e15
);

/**
 * A wall clock, the arguments of `new Date` and `Date.UTC` (`[year, month, day, hour, minute,
 * second, millisecond]`, a 0-indexed month).
 */
export type WallClock = [number, number, number, number, number, number, number];

/**
 * Wall clocks between two years, half of them in the first hours (00:00-03:59) of the last days of
 * a month (the 28th to the 31st, which overflows short months the same as `Date`).
 */
export const wallClock = ({
  minYear = 1971,
  maxYear = 2036,
  maxDay = 31,
}: { minYear?: number; maxYear?: number; maxDay?: number } = {}): fc.Arbitrary<WallClock> =>
  fc.tuple(
    fc.integer({ min: minYear, max: maxYear }),
    fc.integer({ min: 0, max: 11 }),
    fc.oneof(
      fc.integer({ min: 1, max: maxDay }),
      fc.integer({ min: Math.min(28, maxDay), max: maxDay })
    ),
    fc.oneof(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 3 })),
    fc.integer({ min: 0, max: 59 }),
    fc.integer({ min: 0, max: 59 }),
    fc.integer({ min: 0, max: 999 })
  );

/**
 * Wall clocks in the first hours (00:00-03:59) of the last days of a month, between 1971 and 2036.
 */
const monthEnds: fc.Arbitrary<WallClock> = fc.tuple(
  fc.integer({ min: 1971, max: 2036 }),
  fc.integer({ min: 0, max: 11 }),
  fc.integer({ min: 28, max: 31 }),
  fc.integer({ min: 0, max: 3 }),
  fc.integer({ min: 0, max: 59 }),
  fc.integer({ min: 0, max: 59 }),
  fc.integer({ min: 0, max: 999 })
);

/**
 * Epoch milliseconds between 1971 and 2037, two in five on the edges of months and DST (a wall
 * clock in the system's time zone or in UTC), and one in five on the edges of the range (±8.64e15,
 * and a millisecond inside them) unless `edges` is `false`, for properties that move a date out of
 * the range.
 */
export const epoch = ({ edges = true }: { edges?: boolean } = {}): fc.Arbitrary<number> =>
  fc.oneof(
    { weight: 2, arbitrary: fc.integer({ min: Date.UTC(1971, 0, 1), max: Date.UTC(2037, 0, 1) }) },
    {
      weight: 2,
      arbitrary: fc
        .tuple(monthEnds, fc.boolean())
        .map(([wall, utc]) => (utc ? Date.UTC(...wall) : new Date(...wall).getTime())),
    },
    ...(edges ? [{ weight: 1, arbitrary: edge }] : [])
  );

/**
 * IANA time zones with unusual offsets: half-hour and 45-minute ones, 30-minute DST (Lord Howe),
 * the day Apia skipped (2011-12-30), Chatham (+12:45/+13:45), negative DST (Dublin, Casablanca),
 * DST at midnight (São Paulo), the edges of the offsets (Kiritimati, `Etc/GMT+12`), fixed offsets
 * and UTC.
 */
export const zones: string[] = [
  "UTC",
  "America/New_York",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Kathmandu",
  "Asia/Tehran",
  "Australia/Adelaide",
  "Australia/Eucla",
  "Australia/Lord_Howe",
  "America/St_Johns",
  "Pacific/Marquesas",
  "Pacific/Apia",
  "Pacific/Chatham",
  "Pacific/Kiritimati",
  "Etc/GMT+12",
  "Europe/Dublin",
  "America/Sao_Paulo",
  "Africa/Casablanca",
  "+05:30",
  "-08:00",
  "+13:45",
];

/**
 * One of `zones`, UTC and the system's ("America/New_York") first, the zones shrink toward them.
 */
export const zone: fc.Arbitrary<string> = fc.constantFrom(...zones);

/**
 * One of the given units (the units differ between the properties).
 */
export const unit = <const Unit extends string>(units: readonly Unit[]): fc.Arbitrary<Unit> =>
  fc.constantFrom(...units);

/**
 * A non-zero amount of a unit to add, half of them from a fixed list (`-13` to `40`), the others up
 * to 100 either way.
 */
export const amount: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(1, -1, 2, -3, 5, 12, -13, 40),
  fc.integer({ min: -100, max: 100 }).filter((value) => value !== 0)
);

/**
 * Locales with Latin digits: other scripts, right-to-left ones, 12 and 24-hour clocks, and other
 * orders of day, month and year.
 */
export const locale: fc.Arbitrary<string> = fc.constantFrom(
  "en-US",
  "fr",
  "de",
  "en-GB",
  "es",
  "ja",
  "ru",
  "cs",
  "pl",
  "uk",
  "he",
  "ar-u-nu-latn"
);

/**
 * The format tokens of Day.js core.
 */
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
] as const;

/**
 * Format templates of core tokens, separators and bracketed literals (with the letters of tokens in
 * them), mostly tokens.
 */
export const template: fc.Arbitrary<string> = fc
  .array(
    fc.oneof(
      { weight: 6, arbitrary: fc.constantFrom(...coreTokens) },
      { weight: 3, arbitrary: fc.constantFrom(" ", "-", ":", "/", ".", ", ", "T") },
      {
        weight: 1,
        arbitrary: fc
          .string({ unit: fc.constantFrom("Y", "M", "D", "H", "a", "x", " ", "日"), maxLength: 6 })
          .map((text) => `[${text}]`),
      }
    ),
    { maxLength: 8 }
  )
  .map((parts) => parts.join(""));

/**
 * The units of a duration object.
 */
const durationUnits = [
  "milliseconds",
  "seconds",
  "minutes",
  "hours",
  "days",
  "weeks",
  "months",
  "years",
] as const;

/**
 * Duration inputs, every constructor form: numbers of milliseconds (up to 1e12, negative and
 * fractional ones), objects of any units (negative values too) and ISO 8601 strings.
 */
export const durationInput: fc.Arbitrary<number | string | Record<string, number>> = fc.oneof(
  fc
    .tuple(
      fc.integer({ min: 0, max: 11 }),
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.boolean(),
      fc.oneof(
        { weight: 3, arbitrary: fc.constant(1) },
        { weight: 1, arbitrary: fc.constant(0.37) }
      )
    )
    .map(
      ([power, fraction, negative, scale]) =>
        (negative ? -1 : 1) * Math.round(fraction * 10 ** power) * scale
    ),
  fc.dictionary(
    fc.constantFrom(...durationUnits),
    fc.oneof(
      { weight: 3, arbitrary: fc.integer({ min: 0, max: 199 }) },
      { weight: 1, arbitrary: fc.integer({ min: -100, max: 99 }) }
    ),
    { maxKeys: durationUnits.length }
  ),
  fc
    .tuple(
      fc.nat(2),
      fc.nat(12),
      fc.nat(4),
      fc.nat(39),
      fc.nat(29),
      fc.nat(99),
      fc.nat(99),
      fc.nat(999)
    )
    .map(
      ([years, months, weeks, days, hours, minutes, seconds, fraction]) =>
        `P${years}Y${months}M${weeks}W${days}DT${hours}H${minutes}M${seconds}.${fraction}S`
    )
);

/**
 * Duration objects of calendar and clock units (no weeks or milliseconds), each between -59 and 59.
 */
export const durationObject: fc.Arbitrary<Record<string, number>> = fc.record(
  {
    years: fc.integer({ min: -59, max: 59 }),
    months: fc.integer({ min: -59, max: 59 }),
    days: fc.integer({ min: -59, max: 59 }),
    hours: fc.integer({ min: -59, max: 59 }),
    minutes: fc.integer({ min: -59, max: 59 }),
    seconds: fc.integer({ min: -59, max: 59 }),
  },
  { requiredKeys: [] }
);
