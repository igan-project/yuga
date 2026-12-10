import type { yuga } from "yugajs";

type Instance = yuga.Yuga;

/**
 * The fiscal units `startOf`, `endOf`, `add`, `subtract` and `diff` read, case-insensitive like the
 * core's.
 */
type FiscalUnit = "fiscalYear" | "fiscalYears" | "fiscalQuarter" | "fiscalQuarters";

/**
 * A fiscal quarter in moment-fquarter's shape, see `Yuga#fquarter`.
 */
export interface FiscalQuarter {
  /**
   * The fiscal quarter, 1 to 4.
   */
  quarter: number;
  /**
   * The calendar year the fiscal year starts in (not by `yearNamedBy`).
   */
  year: number;
  /**
   * The calendar year the fiscal year ends in, `null` when it is the calendar year.
   */
  nextYear: number | null;
  /**
   * `"Q3 2024/25"`, or `"Q3 2024"` for a calendar year.
   */
  toString(): string;
}

/**
 * The config of the extension.
 */
export interface FiscalConfig {
  /**
   * The first month of the fiscal year, 0 is January (the default) and 3 is April. A locale's
   * `fiscalStartMonth` comes first.
   */
  startMonth?: number;
  /**
   * The calendar year that names the fiscal year: the one it ends in (the default, the US federal
   * "FY2025" starts in October 2024) or the one it starts in. It makes no difference when the
   * fiscal year starts in January.
   */
  yearNamedBy?: "start" | "end";
}

declare module "yugajs" {
  export namespace yuga {
    export interface Locale {
      /**
       * The first month of the fiscal year in the locale, 0 is January and 3 is April. It comes
       * before the `startMonth` the `fiscal` extension was given.
       */
      fiscalStartMonth?: number;
    }

    export interface Yuga {
      /**
       * The fiscal year, named after the calendar year it ends in or starts in (`yearNamedBy`). The
       * setter moves by the difference in years, the same as `year(n)`.
       */
      fiscalYear(): number;
      fiscalYear(value: number): yuga.Yuga;

      /**
       * The fiscal quarter, 1 to 4, the first one starts in the first month of the fiscal year. The
       * setter keeps the month within the quarter, the same as `quarter(n)`.
       */
      fiscalQuarter(): number;
      fiscalQuarter(value: number): yuga.Yuga;

      /**
       * The fiscal quarter in the shape of moment-fquarter's `fquarter`, for code moving from it.
       *
       * NOTE: `startMonth` is 1 for January, 4 for April (moment-fquarter's), and the extension's
       * (or the locale's) start month when omitted, not moment-fquarter's April. `year` is the
       * calendar year the fiscal year starts in, whatever `yearNamedBy` is.
       *
       * @example
       *   yuga("2024-05-15").fquarter(4).toString(); // "Q1 2024/25"
       */
      fquarter(startMonth?: number): FiscalQuarter;

      /**
       * NOTE: Each takes the core's units too, an overload of the fiscal ones alone wouldn't leave
       * the class assignable to the interface.
       *
       * `"fiscalYear"` and `"fiscalQuarter"` (and their plurals) are the start of the fiscal year
       * or quarter, and its last millisecond. In `add`, `subtract` and `diff` they are the
       * calendar's years and quarters, which a fiscal one is as long as.
       */
      startOf(unit: yuga.Unit | "isoWeek" | FiscalUnit): yuga.Yuga;
      endOf(unit: yuga.Unit | "isoWeek" | FiscalUnit): yuga.Yuga;
      add(value: number, unit?: yuga.Unit | FiscalUnit): yuga.Yuga;
      subtract(value: number, unit?: yuga.Unit | FiscalUnit): yuga.Yuga;
      diff(
        that?: yuga.Parsable,
        unit?: yuga.Unit | FiscalUnit,
        options?: boolean | yuga.DiffOptions
      ): number;
    }
  }
}

/**
 * The year or quarter of a fiscal unit (`fiscalYear` is a `year`, `fiscalQuarter` a `quarter`),
 * undefined for any other unit.
 */
const kindOf = (unit?: string): string | undefined =>
  /^fiscal(year|quarter)s?$/i.exec(<string>unit)?.[1]!.toLowerCase();

/**
 * The fiscal quarter of an instance in a fiscal year starting in a month ( when invalid).
 */
const quarterOf = ({ M }: Instance, month: number): number =>
  Math.floor(((M - month + 12) % 12) / 3) + 1;

/**
 * Fiscal years and quarters: `fiscalYear` and `fiscalQuarter`, moment-fquarter's `fquarter`, the
 * `FY` and `FQ` format tokens, and the units `fiscalYear` and `fiscalQuarter`.
 * `yugajs/extension/fiscal`.
 */
export const fiscal: yuga.Extension<FiscalConfig | undefined> = (
  config,
  { prototype },
  factory
) => {
  const { startMonth = 0, yearNamedBy = "end" } = config ?? {};
  const proto = <Record<string, (...args: unknown[]) => unknown>>(<unknown>prototype);

  // NOTE: The locale's first, then the extension's.
  const monthIn = ({ fiscalStartMonth }: yuga.Locale): number => fiscalStartMonth ?? startMonth;
  const monthOf = (instance: Instance): number => monthIn(factory.locales[instance.locale()]!);

  // NOTE: An invalid instance reads `NaN` throughout.
  const yearOf = ({ y, M }: Instance, month: number): number =>
    y - +(M < month) + +(month > 0 && yearNamedBy === "end");

  /**
   * The start, or the end (the start of the next unit minus 1 ms), of the fiscal year (12 months)
   * or the fiscal quarter (3) of an instance.
   */
  const bounds = (instance: Instance, size: number, end?: boolean): Instance =>
    end
      ? // NOTE: The start of the next one, minus 1 ms.
        bounds(instance.add(size, "month"), size).add(-1)
      : // NOTE: The unit starts at the start of a month, some months back. Moving by months clamps
        // the date and keeps the time, which a skipped midnight moved (Casablanca on August 1st
        // 1976): the start of the month is looked up again.
        instance
          .add(-(((instance.M - monthOf(instance) + 12) % 12) % size), "month")
          .startOf("month");

  // NOTE: Core doesn't know the units, so its methods are wrapped. `startOf` and `endOf` (the unit
  // is the first argument) find the bounds, `add`, `subtract` and `diff` (the second) only map the
  // units to the same months of a year or a quarter. No hook in core: both are public methods, and
  // the other units pay one pattern test.
  for (const [name, at] of <const>[
    ["startOf", 0],
    ["endOf", 0],
    ["add", 1],
    ["subtract", 1],
    ["diff", 1],
  ]) {
    const original = proto[name]!;

    proto[name] = function (this: Instance, ...args: unknown[]) {
      const kind = kindOf(<string>args[at]);

      if (kind) {
        if (at) args[at] = kind;
        else return bounds(this, kind < "r" ? 3 : 12, name === "endOf");
      }

      return original.apply(this, args);
    };
  }

  for (const [name, token, read, unit] of <const>[
    ["fiscalYear", "FY", yearOf, "year"],
    ["fiscalQuarter", "FQ", quarterOf, "quarter"],
  ]) {
    proto[name] = <never>function (this: Instance, value?: number) {
      const current = read(this, monthOf(this));

      return value === undefined ? current : this.add(value - current, unit);
    };
    factory.$.formatToken(token, (instance, locale) => read(instance, monthIn(locale)));
  }

  prototype.fquarter = function (this: Instance, month?: number): FiscalQuarter {
    // NOTE: moment-fquarter's months start at 1, and 0 is its default.
    const first = month ? month - 1 : monthOf(this);
    const year = this.y - +(this.M < first);
    const quarter = quarterOf(this, first);

    return {
      quarter,
      year,
      nextYear: first ? year + 1 : null,
      toString: () => `Q${quarter} ${year}` + (first ? `/${String(year + 1).slice(-2)}` : ""),
    };
  };
};
