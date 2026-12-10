import type { yuga } from "yugajs";

type Instance = yuga.Yuga;

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * The calendar of the instance (`"persian"`, `"islamic-umalqura"`, `"hebrew"`, `"gregory"`,
       * `"iso8601"`…, every calendar `Temporal` has), `"iso8601"` by default.
       *
       * With an id, the same moment in that calendar: its years, months and dates are the
       * calendar's (`year()`, `month()`, `date()`, `daysInMonth()`, their setters, `startOf`,
       * `endOf`, `add`, `subtract`, `diff`, `format` and the parsing of `custom-parse-format`). The
       * calendar is part of the instance's locale (`"en-u-ca-persian"`, which `locale()` returns),
       * a locale such as `"fa-IR-u-ca-persian"` has it too, and setting another locale replaces
       * it.
       *
       * NOTE: Months are 0-based like the core's, `month()` is the ordinal month of the year (the
       * Hebrew Adar I is 5 in a leap year) and `monthCode()` names it. The time and the day of the
       * week are the same in every calendar. These are ISO's: the weeks (`week()`, `isoWeek()`,
       * `weekYear()`, the `W` and `w` tokens), `toPlainDate()`, `toTemporal()`, `toString()`, the
       * default `format()` and the recurrences of `yugajs/plugin/recurrence` (RFC 5545 has the ISO
       * calendar only), `diff(…, "year")` is whole months over 12 (the months are the calendar's),
       * and `exact: true` counts ISO months. In the repeated hour of a fall back, setting a date
       * keeps the earlier offset. A two-digit `YY` of a parsed format is read as a year of the ISO
       * century (`"03"` is the year 2003 of the calendar), use `YYYY`.
       *
       * NOTE: `yugajs/extension/calendar` has a `calendar()` of its own, whichever is installed
       * last is the one.
       *
       * @throws { RangeError } When the calendar is unknown.
       */
      calendar(): string;
      calendar(id: "iso8601"): yuga.Yuga;
      calendar(id: "gregory"): yuga.Yuga;
      calendar(id: "persian"): yuga.Yuga;
      calendar(id: "islamic"): yuga.Yuga;
      calendar(id: "islamic-civil"): yuga.Yuga;
      calendar(id: "islamic-tbla"): yuga.Yuga;
      calendar(id: "islamic-umalqura"): yuga.Yuga;
      calendar(id: "hebrew"): yuga.Yuga;
      calendar(id: "chinese"): yuga.Yuga;
      calendar(id: "dangi"): yuga.Yuga;
      calendar(id: "japanese"): yuga.Yuga;
      calendar(id: "buddhist"): yuga.Yuga;
      calendar(id: "roc"): yuga.Yuga;
      calendar(id: "coptic"): yuga.Yuga;
      calendar(id: "ethiopic"): yuga.Yuga;
      calendar(id: "ethioaa"): yuga.Yuga;
      calendar(id: "indian"): yuga.Yuga;
      calendar(id: string): yuga.Yuga;

      /**
       * The code of the instance's month (`"M05L"` is a leap month), the same in every year, where
       * `month()` is the position in the year. `"M01"` to `"M12"` in the ISO calendar, empty when
       * invalid.
       */
      monthCode(): string;
    }

    export interface Factory {
      /**
       * The calendar of new instances, ISO by default (the same as the global `locale`, which it
       * sets: `yuga.calendar("persian")` is `yuga.locale("en-u-ca-persian")` in `en`). Returns the
       * calendar in use.
       *
       * @throws { RangeError } When the calendar is unknown.
       */
      calendar(id?: string): string;
    }
  }
}

/**
 * The calendar of a locale name (`-u-ca-persian`, with the values of other keywords before it), the
 * part before it, and the one after.
 */
const CA = /(-u(?:-[a-z\d]{2,8})*?)-ca((?:-[a-z\d]{3,8})+)/;

/**
 * The calendar ids of locale names for the hooks, `""` for the ISO calendar (and Gregorian, whose
 * fields are the same). Bounded by the locales.
 */
const ids = new Map<string, string>();

/**
 * Temporal's id of a calendar (`"islamicc"` is `"islamic-civil"`).
 *
 * @throws { RangeError } When the calendar is unknown.
 */
const canonical = (id: string): string => new Temporal.PlainDate(1970, 1, 1, id).calendarId;

/**
 * The calendar of a locale name, `undefined` for none or an unknown one (`Intl` ignores those).
 */
const known = (name: string): string | undefined => {
  try {
    return canonical(CA.exec(name)![2]!.slice(1));
  } catch {
    return undefined;
  }
};

/**
 * The last name `idOf` read and its calendar.
 */
let last = "";
let lastId = "";

/**
 * `known` for the hooks (called on every `add` and `startOf` of a year or month, instances in the
 * ISO calendar pay a lookup), `""` when its fields are ISO's.
 *
 * NOTE: perf, most instances have the locale of the last one.
 */
const idOf = (name: string): string => {
  if (name === last) return lastId;

  let id = ids.get(name);

  if (id === undefined) {
    id = known(name);
    ids.set(name, (id = id === "gregory" || id === "iso8601" ? "" : (id ?? "")));
  }

  return ((last = name), (lastId = id));
};

/**
 * The instance as a zoned date time in its calendar. It must be valid.
 */
const zonedOf = (instance: Instance, id: string): Temporal.ZonedDateTime =>
  instance.$T!.withCalendar(id);

/**
 * The `Intl` formatters of the names of a locale, calendar and time zone (and style), at most 1000.
 */
const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * A part of an instance's date as `Intl` writes it in its locale and calendar.
 *
 * NOTE: The names come from `Intl` (the months of the Hebrew calendar depend on the year, the era
 * of the Japanese one on the day), a formatter for each locale, calendar, time zone and style.
 */
const partOf = (
  instance: Instance,
  locale: yuga.Locale,
  type: "month" | "era",
  style: "long" | "short" | "narrow",
  withDay?: boolean
): string => {
  const calendar = idOf(instance.$l) || "gregory";
  const zone = instance.$z ?? Temporal.Now.timeZoneId();
  const key = `${locale.name}|${calendar}|${zone}|${type}|${style}|${withDay}`;
  let formatter = formatters.get(key);

  if (!formatter) {
    if (formatters.size > 999) formatters.clear();
    formatters.set(
      key,
      (formatter = new Intl.DateTimeFormat(locale.name, {
        calendar,
        timeZone: zone,
        [type]: style,
        day: withDay ? "numeric" : undefined,
      }))
    );
  }

  const parts = formatter.formatToParts(instance.$e);

  // NOTE: A month alone has what follows it (Japanese's "5月").
  const from = parts.findIndex((part) => part.type === type);

  return parts
    .filter((_, at) => at === from || (type === "month" && !withDay && at > from))
    .map((part) => part.value)
    .join("");
};

/**
 * Adds the `calendar()` of an instance, the calendars of every `Temporal` calendar, and what
 * `month`, `date` and `year` need to work in them. `yugajs/extension/calendar-systems`.
 *
 * Core reads and writes the wall clock through `yuga.$.calendar`, the hooks it has for another
 * calendar's fields, so the methods that move through years, months and dates (`set`, `add`,
 * `startOf`…) are core's. An instance in another calendar keeps it in its locale (`"fa-u-ca-
 * persian"`), so every method that returns an instance keeps it too.
 *
 * Install it after `yugajs/extension/day-of-year` and `yugajs/extension/is-leap-year` for their
 * `dayOfYear()` and `isLeapYear()` to be the calendar's.
 */
export const calendarSystems: yuga.Extension<undefined> = (_, Yuga, factory) => {
  const { prototype } = Yuga;
  const { calendar: hooks, formatToken } = factory.$;
  const { daysInMonth } = prototype;

  /**
   * The name of a locale with a calendar (the same locale without it for ISO), registered: a locale
   * of its own that has the data of the one it is made of.
   */
  const named = (base: string, calendar: string): string => {
    const stripped = base.replace(CA, "$1").replace(/-u$/, "");
    const name = `${stripped}${/-u-/.test(stripped) ? "" : "-u"}-ca-${calendar}`;

    return calendar === "iso8601"
      ? stripped
      : (factory.locale(
          name,
          factory.locales[name] ??
            Object.create(factory.locales[stripped] ?? factory.en, { name: { value: name } }),
          true
        ) ?? name);
  };

  // NOTE: An unknown calendar is ignored (the `calendar` option of a config).
  hooks.locale = (name, id) => {
    try {
      return named(name, canonical(id));
    } catch {
      return undefined;
    }
  };

  // NOTE: Called when an instance is created, with the fields of the ISO calendar built first.
  hooks.fields = (instance) => {
    const id = idOf(instance.$l);

    if (id && instance.$v) {
      const writable = <{ $c?: number[] }>(<unknown>instance);

      // NOTE: A call builds the fields, the ISO ones (the wall clock), not a clone's cache.
      writable.$c = undefined;
      instance.year();

      const fields = writable.$c!;

      // NOTE: The ISO date at indexes 10 to 12, after the offset and its window (the system's
      // time zone has neither until they are read).
      fields[10] = fields[0]!;
      fields[11] = fields[1]!;
      fields[12] = fields[2]!;

      // NOTE: The ISO fields are the wall clock, a date in another calendar needs no time zone (and
      // the ends of the range of epochs are inside the range of dates, in any calendar).
      const date = new Temporal.PlainDate(fields[0]!, fields[1]! + 1, fields[2]!, id);

      fields[0] = date.year;
      fields[1] = date.month - 1;
      fields[2] = date.day;

      return fields;
    }

    // NOTE: perf, ISO fields (a clone's in `locale`) are kept, another calendar's are dropped.
    const fields = (<{ $c?: number[] }>(<unknown>instance)).$c;

    return fields && fields.length > 10 ? undefined : fields;
  };

  hooks.fromWall = (of, wall, zone, prefer) => {
    const id = idOf((<Instance>of).$l ?? factory.$.localeOf(<yuga.Config>(<unknown>of)).name);

    if (!id) return undefined;

    try {
      // NOTE: Dates overflow the same as `Date`'s (month 12 is the first of the next year): the
      // month is added to the first of the year, then the days to the first of the month. The time
      // is core's, with the ISO date.
      const [year, month, date, ...time] = wall;
      const iso = Temporal.PlainDate.from({
        calendar: id,
        year: Math.trunc(year!),
        month: 1,
        day: 1,
      })
        .add({ months: Math.trunc(month!) })
        .add({ days: Math.trunc(date!) - 1 })
        .withCalendar("iso8601");

      return (<(wall: number[], zone?: string, prefer?: Instance) => number>factory.$.fromWall)(
        [iso.year, iso.month - 1, iso.day, ...time],
        zone,
        prefer
      );
    } catch {
      return NaN;
    }
  };

  // NOTE: The months between their year months, whatever the dates.
  hooks.months = (a, b) => {
    const id = idOf(a.$l);

    return id
      ? zonedOf(<Instance>a, id)
          .toPlainDate()
          .toPlainYearMonth()
          .until(
            zonedOf(<Instance>b, id)
              .toPlainDate()
              .toPlainYearMonth(),
            {
              largestUnit: "month",
            }
          ).months
      : undefined;
  };

  hooks.add = (instance, value, unit, prefer) => {
    const id = idOf(instance.$l);

    try {
      // NOTE: Truncated the same as core (`Date`'s setters): the year and month it lands on.
      const by = (current: number, times: number) => Math.trunc(current + value * times) - current;

      const zoned = zonedOf(instance, id);
      const duration =
        unit === "y"
          ? { years: by(instance.y, 1) }
          : unit === "M" || unit === "q"
            ? { months: by(instance.M, unit === "q" ? 3 : 1) }
            : { days: Math.round(value * (unit === "w" ? 7 : 1)) };

      // NOTE: A set keeps the offset of the instance in a repeated hour (`fromWall`'s `prefer`).
      if (!prefer) return zoned.add(duration).epochMilliseconds;

      const iso = zoned.toPlainDate().add(duration).withCalendar("iso8601");

      return (<(wall: number[], zone?: string, prefer?: Instance) => number>factory.$.fromWall)(
        [iso.year, iso.month - 1, iso.day, instance.h, instance.m, instance.s, instance.ms],
        instance.$z,
        instance
      );
    } catch {
      return NaN;
    }
  };

  hooks.bounds = (instance, unit, weekStart, which) => {
    const id = idOf(instance.$l);

    try {
      const zoned = zonedOf(instance, id);
      const date = zoned.toPlainDate();
      let start = date;
      let step: Temporal.DurationLike = { days: 1 };

      if (unit === "w") {
        start = date.subtract({ days: (date.dayOfWeek - weekStart + 7) % 7 });
        step = { days: 7 };
      } else if (unit === "M" || unit === "q") {
        // NOTE: Quarters are 3 months from the first of the year, by position.
        start = date.with({
          month: unit === "q" ? date.month - ((date.month - 1) % 3) : date.month,
          day: 1,
        });
        step = { months: unit === "q" ? 3 : 1 };
      } else if (unit === "y") {
        start = date.with({ month: 1, day: 1 });
        step = { years: 1 };
      }

      const at = (day: Temporal.PlainDate) =>
        day.toZonedDateTime(zoned.timeZoneId).epochMilliseconds;

      return [which === 2 ? NaN : at(start), which === 1 ? NaN : at(start.add(step)) - 1];
    } catch {
      return [NaN, NaN];
    }
  };

  prototype.calendar = function (this: Instance, id?: string) {
    return id === undefined
      ? (known(this.$l) ?? "iso8601")
      : Yuga.create(this.$e, this.$z, named(this.$l, canonical(id)));
  } as Instance["calendar"];

  factory.calendar = (id?: string) => {
    if (id) factory.locale(named(factory.locale()!, canonical(id)));

    return known(factory.locale()!) ?? "iso8601";
  };

  prototype.monthCode = function (this: Instance) {
    return this.$v ? zonedOf(this, idOf(this.$l) || "iso8601").monthCode : "";
  };

  prototype.daysInMonth = function (this: Instance) {
    const id = idOf(this.$l);

    return id ? (this.$v ? zonedOf(this, id).daysInMonth : NaN) : daysInMonth.call(this);
  };

  // NOTE: The ISO date, `Date`'s string and the default format (ISO 8601) are in the ISO calendar,
  // the fields are the calendar's.
  for (const name of <("toPlainDate" | "toString" | "format")[]>[
    "toPlainDate",
    "toString",
    "format",
  ]) {
    const method = <Function>prototype[name];

    prototype[name] = <never>function (this: Instance, template?: string) {
      return idOf(this.$l) && !template
        ? Yuga.create(this.$e, this.$z, named(this.$l, "iso8601"))[name]()
        : method.call(this, template);
    };
  }

  // NOTE: Only when the extensions are installed before this one.
  const { dayOfYear, isLeapYear } = <{ dayOfYear?: Function; isLeapYear?: Function }>prototype;

  if (dayOfYear)
    prototype.dayOfYear = function (this: Instance, value?: number) {
      const id = idOf(this.$l);

      if (!id) return dayOfYear.call(this, value);

      const day = this.$v ? zonedOf(this, id).dayOfYear : NaN;

      return value == null ? day : this.add(value - day, "day");
    } as Instance["dayOfYear"];
  if (isLeapYear)
    prototype.isLeapYear = function (this: Instance) {
      const id = idOf(this.$l);

      return id ? this.$v && zonedOf(this, id).inLeapYear : isLeapYear.call(this);
    };

  // NOTE: The month names of each template form (`D MMMM` has the names used in a date), for
  // instances in another calendar. The others are the token's own (`formatToken` returns it).
  for (const token of ["MMM", "MMMM"])
    for (const inDate of [false, true]) {
      const style = token === "MMM" ? "short" : "long";
      const other = formatToken(
        token,
        (instance, locale, format) =>
          idOf(instance.$l)
            ? partOf(instance, locale, "month", style, inDate)
            : other!(instance, locale, format),
        inDate
      );
    }

  // NOTE: Moment.js's era tokens: `N` the abbreviated era (`AD`), `NNNN` its name, and the era's
  // year (`yyyy`, at least 4 digits). The Gregorian era in the ISO calendar.
  formatToken("N", (instance, locale) => partOf(instance, locale, "era", "short"));
  formatToken("NNNN", (instance, locale) => partOf(instance, locale, "era", "long"));
  formatToken("yyyy", (instance) => {
    const { eraYear, year } = zonedOf(instance, idOf(instance.$l) || "gregory");

    return String(eraYear ?? year).padStart(4, "0");
  });
};
