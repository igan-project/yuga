import { defineAddon, type yuga, type Addon } from "yugajs";
import { pad } from "../../text.js";
import { fieldsAt, type Writable } from "../../internal.js";
import { propertyOf } from "../../shared/property-of.js";
import { chronology } from "yugajs/addons/chronology";
import { diff } from "yugajs/addons/diff";
import { format as formatAddon } from "yugajs/addons/format";

/**
 * Its own id and the one of its dependency.
 */
type Id = "customChronology" | "chronology" | "diff" | "locales" | "format";

type Instance = yuga.Yuga;

/**
 * A date in a calendar (or an ISO one): its year, its month from 1 and its day from 1.
 */
export interface CustomChronologyDate {
  year: number;
  month: number;
  day: number;
}

/**
 * The fields of a date in a custom calendar, what `fieldsOf` returns.
 */
export interface CustomChronologyFields extends CustomChronologyDate {
  /**
   * The code of the era (`"ce"`), the key of `names(locale).eras`. For the era token `N`.
   */
  era?: string | undefined;

  /**
   * The year within the era, for the era year token `yyyy` (the year by default).
   */
  eraYear?: number | undefined;

  /**
   * The code of the month (`"M01"`), the same in every year, for `monthCode` (`"M"` and the month's
   * number by default). `add` of years keeps the month by it (a month the year lacks is its base
   * month, `"M05L"` is `"M05"`), and by its position without it.
   */
  monthCode?: string | undefined;
}

/**
 * The names of a calendar in a locale.
 */
export interface CustomChronologyNames {
  /**
   * The names of the months, from the first month (`MMMM`).
   */
  months: string[];

  /**
   * The short names of the months (`MMM`), `months` by default.
   */
  monthsShort?: string[] | undefined;

  /**
   * The names of the eras by the era code `fieldsOf` returns (`N` and `NNNN`).
   */
  eras?: Record<string, string> | undefined;
}

/**
 * A calendar that `Temporal` and `Intl` don't know. Every function is called with whole numbers
 * only, and must not depend on the time zone or the time of day: dates are the calendar's days. One
 * that returns anything but the type given (a month or a day that isn't a whole number, a date past
 * the limit) makes the instance invalid.
 */
export interface CustomChronology {
  /**
   * The calendar's date of an ISO date (the proleptic Gregorian one, the month from 1).
   */
  fieldsOf(iso: CustomChronologyDate): CustomChronologyFields;

  /**
   * The ISO date of a date in the calendar. A month or a day past the end carries over to the next
   * year or month, and one before the start to the previous (month 13 of a 12-month year is the
   * first month of the next, month 0 is the last of the previous): `set` and the parsing of
   * `yuga(text, { format, chronology })` rely on it.
   */
  isoOf(date: CustomChronologyDate): CustomChronologyDate;

  /**
   * The date `months` months after another (or before it when negative), its day kept when the new
   * month has it and the month's last day otherwise (the clamping of `add`). The result is the
   * calendar's date.
   */
  addMonths(date: CustomChronologyDate, months: number): CustomChronologyDate;

  /**
   * The days in a month of a year (the month from 1).
   */
  daysInMonth(year: number, month: number): number;

  /**
   * The months in a year.
   */
  monthsInYear(year: number): number;

  /**
   * Whether a year is a leap year, for `isLeapYear()`. Without it the calendar has no leap years
   * and `isLeapYear()` is `false`: supply it for a calendar that has them.
   */
  inLeapYear?(year: number): boolean;

  /**
   * The names of the calendar in a locale (the locale's name, `"en"`), for the tokens `MMMM`,
   * `MMM`, `N` and `NNNN` of `format`. A month is its number when there are none.
   */
  names?(locale: string): CustomChronologyNames;
}

declare module "yugajs" {
  export namespace yuga {
    export interface AddonKinds<Ids extends string> {
      customChronology: { Requires: Id };
    }

    export interface Definitions<
      Ids extends string = never,
      // oxlint-disable-next-line no-unused-vars
      W extends number = number,
      // oxlint-disable-next-line no-unused-vars
      Y extends number = number,
    > {
      /**
       * Calendars that `Temporal` and `Intl` don't know to register for every factory that has
       * `customChronology`, by id (lowercase, ids are read case-insensitively). Refused:
       * `"gregory"` and `"iso8601"` (in any casing, the ISO base the others are read from), and a
       * calendar missing one of the functions `fieldsOf`, `isoOf`, `addMonths`, `daysInMonth` and
       * `monthsInYear`. A registered id replaces a built-in calendar of the same id (`"persian"`,
       * `"coptic"`…) and one defined before. Add each id to `yuga.Chronologies` to type it for
       * `chronology(id)`.
       *
       * @example
       *   yuga.define({
       *     calendars: {
       *       // NOTE: Stand-ins, a real 4-4-5 calendar computes these.
       *       "fiscal-445": {
       *         fieldsOf: (iso) => iso,
       *         isoOf: (date) => date,
       *         addMonths: (date) => date,
       *         daysInMonth: () => 30,
       *         monthsInYear: () => 12,
       *       },
       *     },
       *   });
       */
      calendars?: Record<string, CustomChronology> | undefined;
    }
  }
}

/**
 * The calendars registered with `yuga.define({ calendars })`, by lowercase id, for every factory.
 */
const calendars = new Map<string, CustomChronology>();

// NOTE: Ids are read case-insensitively, kept lowercase.
const pick = (id: string) => calendars.get(id.toLowerCase());

/**
 * The years a calendar's date can be in (the range of dates is about 273,790 years each way from
 * 1970, a margin for calendars that count years differently).
 */
const LIMIT = 1e6;

/**
 * The calendar's date of a call, copied once into a plain object (nothing of the calendar's own
 * object is read again): whole numbers (and a positive day and month for a calendar's date) and a
 * year within the limit, `undefined` for anything else. An era year that isn't a whole number is
 * none.
 */
const read = (
  call: () => CustomChronologyFields,
  iso?: boolean
): CustomChronologyFields | undefined => {
  const { year, month, day, monthCode, era, eraYear } = call();

  return Number.isInteger(year) &&
    Math.abs(year) <= LIMIT &&
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    (iso ? month >= 1 && month <= 12 && day >= 1 && day <= 31 : month >= 1 && day >= 1)
    ? {
        year,
        month,
        day,
        monthCode,
        era,
        eraYear: Number.isInteger(eraYear) ? eraYear : undefined,
      }
    : undefined;
};

/**
 * A whole number a calendar returned, `NaN` for anything else.
 */
const count = (call: () => number): number => {
  const value = call();

  return Number.isInteger(value) ? value : NaN;
};

/**
 * The days since 1970-01-01 of an ISO date (the month from 1), `NaN` past the range of dates.
 */
const dayOf = ({ year, month, day }: CustomChronologyDate): number => {
  const date = new Date(0);

  date.setUTCFullYear(year, month - 1, day);

  return date.getTime() / 864e5;
};

/**
 * The ISO date of the first day of a year.
 */
const firstOf = (calendar: CustomChronology, year: number) =>
  read(() => calendar.isoOf({ year, month: 1, day: 1 }), true);

/**
 * Handles `calendars` of `yuga.define`, which registers calendars that `Temporal` and `Intl` don't
 * know (a fiscal 4-4-5 calendar, the Jalali calendar…), as chronologies of
 * `yugajs/addons/chronology`: `chronology(id)`, `yuga.chronology(id)` and the `chronology` of a
 * config then read the calendar's years, months and dates, and `format`, `add`, `startOf`, `endOf`,
 * `diff`, `set`, `daysInMonth`, `dayOfYear`, `isLeapYear()` and `monthCode` work in it.
 * `chronology` is its dependency, `with` installs it first when the factory lacks it.
 * `yugajs/addons/custom-chronology`.
 *
 * ```ts
 * declare module "yugajs" {
 *   export namespace yuga {
 *     interface Chronologies {
 *       "fiscal-445": true;
 *     }
 *   }
 * }
 *
 * const fiscal = yuga.with(customChronology);
 *
 * yuga.define({
 *   calendars: {
 *     // NOTE: Stand-ins, a real 4-4-5 calendar computes these.
 *     "fiscal-445": {
 *       fieldsOf: (iso) => iso,
 *       isoOf: (date) => date,
 *       addMonths: (date) => date,
 *       daysInMonth: () => 30,
 *       monthsInYear: () => 12,
 *     },
 *   },
 * });
 * fiscal("2024-08-12").or(null)?.chronology("fiscal-445").format("YYYY-MM-DD");
 * ```
 *
 * The calendars are global, `yuga.define({ calendars })` registers one for every factory that has
 * the addon.
 *
 * A registered id joins the `yuga.Chronology` type by declaration merging, in any module of the
 * project: `{ "fiscal-445": true }` added to the interface `yuga.Chronologies` (a `declare module
 * 'yugajs'` block with `export namespace yuga { export interface Chronologies { … } }`, the way the
 * interface's own documentation shows).
 *
 * A calendar without `inLeapYear` has no leap years, `isLeapYear()` is `false`: supply
 * `inLeapYear(year)` for the calendar's leap years.
 *
 * NOTE: A calendar function that returns something that isn't a date (a month that isn't a whole
 * number) makes the instance invalid (`"Invalid Date"`, `NaN` getters), and a calendar missing a
 * function isn't registered. A calendar function that throws throws to the caller. The parsing of
 * month names (`MMMM`) in other calendars is `custom-parse-format`'s limit, use numbers.
 *
 * NOTE: A registered id replaces a built-in calendar of the same id (`"persian"`, `"coptic"`…),
 * except `"gregory"` and `"iso8601"` (in any casing), the ISO calendar the others are read from:
 * those are refused, like any unusable registration. `Temporal` doesn't have a registered calendar:
 * `toTemporal()`, `toPlainDate()`, `toString()` and `toLocaleString()` of its dates are ISO's.
 */
export const customChronology: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "customChronology",
  requires: [chronology, diff, formatAddon],
  install({ Class: Yuga, yuga: factory }) {
    const { prototype } = Yuga;
    const { calendar: hooks, formatToken, isoWallOf, previous } = factory.$;
    const fromWall: (wall: number[], zone?: string, prefer?: Instance) => number =
      factory.$.fromWall;

    factory.$.definers.calendars = (data) => {
      for (const id in data) {
        const calendar = data[id]!;
        const key = id.toLowerCase();

        // NOTE: `gregory` and `iso8601` are the ISO base the chronology addon reads fields from,
        // not alternate calendars: they are refused (any casing).
        if (
          !/^(gregory|iso8601)$/.test(key) &&
          (<(keyof CustomChronology)[]>[
            "fieldsOf",
            "isoOf",
            "addMonths",
            "daysInMonth",
            "monthsInYear",
          ]).every((name) => typeof calendar?.[name] === "function")
        )
          calendars.set(key, calendar);
      }
    };

    // NOTE: Each hook is read once (the `periods` addon's are accessors, they chain what is assigned),
    // then made a plain value, so what is assigned below goes first and calls what was there.
    const before = { ...hooks };

    for (const name in before)
      Object.defineProperty(hooks, name, {
        value: before[<keyof typeof before>name],
        writable: true,
        enumerable: true,
        configurable: true,
      });

    const calendarOf = (instance: Instance | yuga.Config): CustomChronology | undefined =>
      pick((<Instance>instance).$k ?? hooks.chronology!(<yuga.Config>instance));

    /**
     * The calendar's fields of an instance, `undefined` when invalid.
     */
    const fieldsOf = (
      instance: Instance,
      calendar: CustomChronology
    ): CustomChronologyFields | undefined => {
      const [year, month, day] = isoWallOf(instance);

      return instance.$v
        ? read(() => calendar.fieldsOf({ year: year!, month: month! + 1, day: day! }))
        : undefined;
    };

    hooks.known = (id) => !!pick(id) || before.known?.(id);

    hooks.fields = (instance, config) => {
      const id = config ? hooks.chronology!(config) : instance.$k;
      const calendar = pick(id);

      if (!calendar) return before.fields!(instance, config);

      const writable = <Writable>instance;
      const parsable = config?.parsable;

      writable.$k = id;

      if (!instance.$v) return undefined;

      // NOTE: A parsable instance in a chronology that isn't a calendar (one with periods) isn't in this
      // one: invalid, as it is in a built-in calendar (the `periods` addon's rule, in any order).
      if (
        factory.isYuga(parsable) &&
        hooks.chronology!(<yuga.Config>{ chronology: parsable.$k }) !== parsable.$k
      ) {
        writable.$e = NaN;
        writable.$n = -3;
        writable.$c = undefined;

        return undefined;
      }

      // NOTE: The ISO fields are built first, as the chronology addon does.
      const fields = (writable.$c = fieldsAt(writable.$e, writable.$z));
      const date = read(() =>
        calendar.fieldsOf({
          year: fields[0]!,
          month: fields[1]! + 1,
          day: fields[2]!,
        })
      );

      fields[10] = fields[0]!;
      fields[11] = fields[1]!;
      fields[12] = fields[2]!;

      if (!date) {
        // NOTE: A date the calendar can't give is an invalid instance.
        writable.$e = NaN;
        writable.$n = -1;
        writable.$c = undefined;

        return undefined;
      }

      fields[0] = date.year | 0;
      fields[1] = (date.month - 1) | 0;
      fields[2] = date.day | 0;

      return fields;
    };

    hooks.fromWall = (of, wall, zone, prefer) => {
      const calendar = calendarOf(of);

      if (!calendar) return before.fromWall!(of, wall, zone, prefer);

      const [year, month, day, ...time] = wall;
      const iso =
        Number.isFinite(year! + month! + day!) &&
        read(
          () =>
            calendar.isoOf({
              year: Math.trunc(year!),
              month: Math.trunc(month!) + 1,
              day: Math.trunc(day!),
            }),
          true
        );

      return iso ? fromWall([iso.year, iso.month - 1, iso.day, ...time], zone, prefer) : NaN;
    };

    /**
     * The epoch of the start of an ISO date's day.
     */
    const startOfDay = (date: CustomChronologyDate, zone: string | undefined, days = 0): number =>
      fromWall([date.year, date.month - 1, date.day + days, 0, 0, 0, 0], zone);

    hooks.add = (instance, value, unit, prefer) => {
      const calendar = pick(instance.$k);

      if (!calendar) return before.add!(instance, value, unit, prefer);

      const own = fieldsOf(instance, calendar);
      // NOTE: Truncated the same as core: the year and month it lands on.
      const by = (current: number, times: number) => Math.trunc(current + value * times) - current;
      const years = unit === "y" ? by(instance.year, 1) : 0;
      const months = unit === "y" ? 0 : by(instance.month - 1, unit === "q" ? 3 : 1);

      if (!own || !(Math.abs(years * 12 + months) < 1e8)) return NaN;
      if (!years && !months) return instance.$e;

      let date: CustomChronologyDate | undefined = own;

      if (years) {
        const year = own.year + years;
        const length = count(() => calendar.monthsInYear(year));

        // NOTE: A year of more than 1000 months is no year (a buggy calendar must not hang).
        if (!(length <= 1000)) return NaN;

        // NOTE: The month keeps its code ("constrain"): a leap month the year lacks is its base month,
        // and a calendar without codes keeps the month's position.
        const find = (code: string): number | undefined => {
          for (let at = 1; at <= length; at++) {
            const iso = read(() => calendar.isoOf({ year, month: at, day: 1 }), true);

            if (iso && read(() => calendar.fieldsOf(iso))?.monthCode === code) return at;
          }

          return undefined;
        };
        const code = own.monthCode ?? "";
        const month =
          (code && (find(code) ?? find(code.replace(/L$/, "")))) || Math.min(own.month, length);

        date = read(() => ({
          year,
          month,
          day: Math.min(own.day, calendar.daysInMonth(year, month)),
        }));
      }

      const moved = date && months ? read(() => calendar.addMonths(date, months)) : date;
      const iso = moved && read(() => calendar.isoOf(moved), true);

      return iso
        ? fromWall(
            [
              iso.year,
              iso.month - 1,
              iso.day,
              instance.hour,
              instance.minute,
              instance.second,
              instance.millisecond,
            ],
            instance.$z,
            prefer ? instance : undefined
          )
        : NaN;
    };

    hooks.bounds = (instance, unit, weekStart, which) => {
      const calendar = pick(instance.$k);

      if (!calendar) return before.bounds!(instance, unit, weekStart, which);

      const own = fieldsOf(instance, calendar);
      const [year, month, day] = isoWallOf(instance);
      const today = { year: year!, month: month! + 1, day: day! };
      let from: CustomChronologyDate | undefined = today;
      let to: CustomChronologyDate | undefined;
      let days = 1;

      if (!own) return [NaN, NaN];

      if (unit === "d" || unit === "w") {
        // NOTE: A day is the same in every calendar, the ISO date's.
        if (unit === "w") {
          days = 7;
          from = {
            ...today,
            day: today.day - ((instance.dayOfWeek - weekStart + 7) % 7),
          };
        }
      } else {
        // NOTE: Quarters are 3 months from the first of the year, by position.
        // The fourth quarter has every month from the 10th, it ends with the year.
        const first = unit === "y" ? 1 : unit === "q" ? 3 * instance.quarter - 2 : own.month;
        const next = first + (unit === "q" ? 3 : 1);

        from = read(() => calendar.isoOf({ year: own.year, month: first, day: 1 }), true);
        to = read(
          () =>
            calendar.isoOf(
              unit === "y" ||
                (unit === "q" && instance.quarter === 4) ||
                next > calendar.monthsInYear(own.year)
                ? { year: own.year + 1, month: 1, day: 1 }
                : { year: own.year, month: next, day: 1 }
            ),
          true
        );

        if (!from || !to) return [NaN, NaN];
      }

      const start = which === 2 ? NaN : startOfDay(from, instance.$z);
      const end =
        which === 1
          ? NaN
          : (to ? startOfDay(to, instance.$z) : startOfDay(from, instance.$z, days)) - 1;

      return [start, end];
    };

    hooks.months = (a, b) => {
      const calendar = pick(a.$k);

      if (!calendar) return before.months!(a, b);

      // NOTE: The months from the month of `a` to the one of `b`, by the years' months.
      let total = b.month - a.month;

      if (!(Math.abs(a.year - b.year) <= LIMIT)) return NaN;

      for (let year = Math.min(a.year, b.year); year < Math.max(a.year, b.year); year++) {
        const length = count(() => calendar.monthsInYear(year));

        if (!(length <= 1000)) return NaN;

        total += (b.year > a.year ? 1 : -1) * length;
      }

      return total;
    };

    hooks.dayOfYear = (instance) => {
      const calendar = pick(instance.$k);

      if (!calendar) return before.dayOfYear!(instance);

      const [year, month, day] = isoWallOf(instance);
      const first = instance.$v && firstOf(calendar, instance.year);

      return first
        ? Math.round(dayOf({ year: year!, month: month! + 1, day: day! }) - dayOf(first)) + 1
        : NaN;
    };

    hooks.inLeapYear = (instance) => {
      const calendar = pick(instance.$k);

      if (!calendar) return before.inLeapYear!(instance);
      if (!instance.$v) return false;

      const { year: y } = instance;

      return calendar.inLeapYear?.(y) === true;
    };

    const override = (
      name: string,
      get: (
        instance: Instance,
        calendar: NonNullable<ReturnType<typeof pick>>
      ) => number | string | boolean | null
    ) => {
      const inherited = propertyOf(prototype, name);

      Object.defineProperty(prototype, name, {
        configurable: true,
        get(this: Instance): number | string | boolean | null {
          const calendar = pick(this.$k);

          return calendar ? get(this, calendar) : inherited.get!.call(this);
        },
      });
    };

    override("daysInMonth", (instance, calendar) =>
      instance.$v ? count(() => calendar.daysInMonth(instance.year, instance.month)) : NaN
    );

    override("monthCode", (instance, calendar) => {
      const own = fieldsOf(instance, calendar);
      const code = own?.monthCode;

      return own ? (code ?? `M${pad(instance.month)}`) : null;
    });

    hooks.names = (instance, type, style, withDay, locale) => {
      const calendar = pick(instance.$k);

      if (!calendar) return before.names?.(instance, type, style, withDay, locale);

      const own = fieldsOf(instance, calendar);
      const names = calendar.names?.(locale);
      const name =
        type === "era"
          ? names?.eras?.[own?.era ?? ""]
          : (style === "short" && names?.monthsShort ? names.monthsShort : names?.months)?.[
              instance.month - 1
            ];

      // NOTE: Never `Intl`'s, it ignores a calendar it doesn't know (the locale's own is used).
      return name ?? (type === "month" ? String(instance.month) : "");
    };

    // NOTE: The era year, the year by default.
    const other = formatToken("yyyy", (instance, locale, format) => {
      const calendar = pick(instance.$k);

      if (!calendar) return other!(instance, locale, format);

      const own = fieldsOf(instance, calendar);

      const year = own ? (Number.isInteger(own.eraYear) ? own.eraYear! : own.year) : NaN;

      // NOTE: The sign apart from the digits (`-0005`).
      return (year < 0 ? "-" : "") + pad(Math.abs(year), 4);
    });

    const inheritedTemporal = previous("toTemporal");

    // NOTE: A registered calendar is none of Temporal's, one with the id of a built-in one
    // (`"persian"`) neither: its dates are ISO's in `Temporal`, and so are their texts.
    prototype.toTemporal = function (this: Instance) {
      return pick(this.$k) ? this.$T! : inheritedTemporal.f!.call(this);
    };

    const inheritedDiff = previous("diff");

    // NOTE: Core counts years as months over 12, a calendar's years have their own months. The exact
    // difference (the `precise-diff` addon's `exact` option, ignored without it) counts ISO years.
    prototype.diff = function (this: Instance, that, unit, how) {
      const { float, exact } = <{ float?: boolean; exact?: boolean }>(
        (how && typeof how === "object" ? how : { float: how })
      );
      // NOTE: Read once, a missing one is the current time.
      // NOTE: An instance of an older copy of the library has no `$n`, the factory gives it one.
      const end = factory.isYuga(that) && that.$n !== undefined ? that : <yuga.Yuga>factory(that);
      // NOTE: The milliseconds from the other instance, `NaN` for an invalid pair.
      const gap =
        !!pick(this.$k) && !exact && factory.$.unit(unit ?? "") === "y"
          ? inheritedDiff.f!.call(this, end, "millisecond")
          : NaN;

      if (gap !== gap) return inheritedDiff.f!.call(this, end, unit, how);

      const from = Yuga.create(end.$e, this.$z, this.$l, this.$k, end.$n);
      // NOTE: The milliseconds between the microseconds and nanoseconds of the two, which the anchors
      // have from `other`.
      const past = (this.$n - end.$n) / 1e6;
      const sign = this.$e - end.$e + past < 0 ? -1 : 1;
      const anchor = (years: number) => from.add(<0>years, "year").$e;
      // NOTE: The whole years elapsed: the calendar years apart, a year fewer when `other`'s date in
      // that year is past this instance.
      let years = this.year - from.year;

      if ((this.$e - anchor(years) + past) * sign < 0) years -= sign;

      const start = anchor(years);

      const next = anchor(years + sign);

      // NOTE: Past the range of dates, as core's `monthDiff` falls back.
      if (start !== start || next !== next) return inheritedDiff.f!.call(this, end, unit, how);

      return (float ? years + (sign * (this.$e - start + past)) / (next - start) : years) + 0;
    };
  },
});
