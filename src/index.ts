import { diff } from "./diff.js";
import { createFormat, isoYear, offsetString, pad } from "./format.js";
import {
  classOf,
  daysInMonth,
  fieldsAt,
  fieldsOf,
  fromEpoch,
  hasCalendar,
  isYuga,
  isUndefined,
  lengths,
  offsetMinutes,
  sameWindow,
  shortUnit,
  systemZoneId,
  timeClip,
  toNumber,
  wallEpoch,
  wallOf,
  weekOfYear,
  weekStartOf,
  zoneIdOf,
  type Fields,
  type Writable,
} from "./internal.js";
import { en, locale, locales } from "./locale.js";
import { boundsOf, valueOfAdd } from "./manipulate.js";
import { createUtils, localeNameOf, setDefaultZone, type Settings } from "./utils.js";

/**
 * The locale object of an instance, `en` when its name isn't registered.
 *
 * NOTE: perf, `en` is read by name: a lookup by a name that varies (`en`, then `fr`…) is a slow
 * keyed load once it has seen two, and the default is the one most instances have.
 */
const localeOf = ({ $l }: yuga.Yuga): yuga.Locale =>
  ($l === "en" ? locales["en"] : locales[$l]) ?? en;

/**
 * The formatters of the time zone names (`toString`, `offsetName`) by time zone and length (short,
 * long).
 *
 * NOTE: Bounded by the time zones, an instance's is a canonical id (see `zoneIdOf`).
 */
const zoneNames: Record<string, [short?: Intl.DateTimeFormat, long?: Intl.DateTimeFormat]> =
  Object.create(null);

/**
 * The name of an instance's time zone at its moment in `en-US` (`"EDT"`, or `"Eastern Daylight
 * Time"` when long). Throws a `RangeError` when invalid.
 *
 * NOTE: perf, a formatter per time zone and length (building one is slow). Names are never cached
 * since ICU can change one on any date, even without a transition. The narrow weekday is the
 * cheapest field to format alongside the name (1.5x the default date's speed), with the same
 * names.
 */
const zoneNameOf = (instance: yuga.Yuga, long: boolean): string => {
  const zone = instance.$z ?? systemZoneId(instance.$e);
  const text = ((zoneNames[zone] ??= [])[+long] ??= new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    timeZoneName: long ? "long" : "short",
    weekday: "narrow",
  })).format(instance.$e);

  // NOTE: perf, `format` is twice as fast as `formatToParts`. The name follows the weekday and its
  // comma ("W, Central European Summer Time"), the weekday has no space.
  return text.slice(text.indexOf(" ") + 1);
};

/**
 * The offset of an instance in seconds east of UTC, cached along with its fields.
 */
const secondsOf = (instance: yuga.Yuga): number => fieldsOf(instance)[8]!;

/**
 * An instance at a fixed offset (see `Yuga#utcOffset`).
 */
const withOffset = (
  instance: yuga.Yuga,
  offset: number | string,
  keepLocalTime: boolean | undefined
): yuga.Yuga => {
  // NOTE: The same as Day.js, the first `±HH`, `±HHmm` or `±HH:mm` of a string (anything else keeps
  // the instance), and a number is hours when it's 16 or less in absolute value.
  if (typeof offset === "string") {
    const text = /[+-]\d\d(?::?\d\d)?/.exec(offset)?.[0];

    if (!text) return instance;

    offset = offsetMinutes(text);
  }

  offset = toNumber(offset);

  // NOTE: A fixed offset is a time zone of its own ("-04:00"), so DST doesn't apply to it, and
  // "+00:00" is UTC. An offset of a day or more (or not a number) is no time zone, an invalid
  // instance (see `tz`).
  return instance.tz(
    offsetString(Math.round(Math.abs(offset) <= 16 ? offset * 60 : offset), ":"),
    keepLocalTime
  );
};

/**
 * The same moment, or wall clock, in a time zone (`undefined` is the system's) and the locale and
 * chronology of an instance. The wall clock keeps the instance's offset when the time zone has it
 * there (the same as `set`), so its own time zone is a no-op in the repeated hour of a DST fall
 * back.
 */
const move = (instance: yuga.Yuga, zone: string | undefined, keepLocalTime?: boolean): yuga.Yuga =>
  classOf(instance).create(
    keepLocalTime && instance.$v
      ? wallEpoch(instance, wallOf(instance), zone, instance)
      : instance.$e,
    zone,
    instance.$l,
    instance.$k
  );

/**
 * The days since the Unix Epoch of the last `toISOString`, and its `YYYY-MM-DD`.
 */
let isoDay = NaN;
let isoDate = "";

/**
 * The index of a cached unit in the fields of an instance (the wall clock, then the day of the
 * week), -1 for the others.
 *
 * NOTE: perf, a `switch` is several times faster than a lookup in an object or a list.
 */
const fieldIndex = (unit: yuga.Unit.Short): number => {
  switch (unit) {
    case "y":
      return 0;
    case "M":
      return 1;
    case "D":
      return 2;
    case "h":
      return 3;
    case "m":
      return 4;
    case "s":
      return 5;
    case "ms":
      return 6;
    case "d":
      return 7;
    default:
      return -1;
  }
};

/**
 * A new instance at an epoch, in the time zone, locale and chronology of another.
 */
const derive = (instance: yuga.Yuga, epoch: number): yuga.Yuga =>
  classOf(instance).create(epoch, instance.$z, instance.$l, instance.$k);

/**
 * The start (`which` 1), the end (2) or both (3) of a unit of an instance, in its time zone and
 * locale. Without a unit both are the epoch itself.
 */
const boundsOfUnit = (
  instance: yuga.Yuga,
  unit: yuga.Unit | "isoWeek" | undefined,
  which: 1 | 2 | 3
): [number, number] =>
  isUndefined(unit)
    ? [instance.$e, instance.$e]
    : boundsOf(instance, unit, weekStartOf(localeOf(instance)), which);

/**
 * Moves an instance by an object (or `null`): by its `add` handler when an addon added one (see
 * `yuga.$.handlers`), otherwise read as a number the same as before.
 *
 * NOTE: perf, out of `add` and `subtract` so the handlers (which call `add` again) aren't inlined
 * into them, V8 would run out of its inlining budget.
 */
const shiftBy = (
  instance: yuga.Yuga,
  value: object | null,
  unit: yuga.Unit | undefined,
  sign: 1 | -1
): yuga.Yuga =>
  classOf(instance)
    .$.handlers.get(<object>value?.constructor)
    ?.add?.(instance, <never>value, sign) ?? instance.add(toNumber(value) * sign, unit);

/**
 * Sets an instance by an object (or `null`) with its `set` handler when an addon added one (see
 * `yuga.$.handlers`), nothing without one: `set` then reads it as a unit, the same as before.
 *
 * NOTE: perf, out of `set` for the same reason as `shiftBy`: the handlers call `set` again, inlined
 * into it V8 would run out of its inlining budget (and `set` is behind every unit setter).
 */
const setBy = (instance: yuga.Yuga, values: object | null): yuga.Yuga | undefined =>
  classOf(instance)
    .$.handlers.get(<object>values?.constructor)
    ?.set?.(instance, <never>values);

// NOTE: Addons add methods to `yuga.Yuga` (see `yuga.with`), which the class itself doesn't
// have, so the class merges with the interface instead of implementing it.
// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
export interface Yuga extends yuga.Yuga {}
// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
export class Yuga {
  declare readonly $isYugaClass: true;

  // NOTE: The state of a factory, set by `make` on its class (every factory has its own class, see
  // `yuga.with`): the hooks, the settings, the factory, the formatter and the addons installed.
  declare static $: yuga.Utils;
  declare static s: Settings;
  declare static f: yuga.Factory;
  declare static g: ReturnType<typeof createFormat>["format"];
  declare static a: readonly (readonly [Addon<never>, unknown])[];

  get $v(): boolean {
    // NOTE: `NaN` is the only value not equal to itself.
    return this.$e === this.$e;
  }

  /**
   * Milliseconds since the Unix Epoch, `NaN` when invalid. Along with `$z` it is the whole state of
   * the instance, the unit fields below are derived from both (see `fieldsOf`).
   */
  declare readonly $e: number;

  /**
   * The IANA time zone of the instance, `undefined` is the system's (which `Date` follows).
   */
  declare readonly $z: string | undefined;

  /**
   * The name of the instance's locale (`"en"`), the global locale when it was created. Its language
   * only, the calendar is the chronology.
   */
  declare readonly $l: string;

  /**
   * The calendar of the instance, its chronology (`"iso8601"`, the global one when it was created).
   * Core only keeps it and passes it on, `yugajs/addons/chronology` reads and sets it (see
   * `yuga.$.calendar`).
   */
  declare readonly $k: string;

  /**
   * The zoned date time of the instance, `null` when invalid.
   *
   * NOTE: Built on first access and cached, the hot paths (parsing, getters, comparisons and most
   * setters in the system's time zone or UTC) don't need it.
   */
  get $T(): Temporal.ZonedDateTime | null {
    return ((<Writable>(<unknown>this)).$d ??= fromEpoch(this.$e, this.$z));
  }

  // NOTE: The unit fields are computed together (`fieldsOf`) on the first read of any of them,
  // most instances are created and compared or formatted without reading every unit.
  //
  // NOTE: perf, every accessor is its own function literal. Closures of one literal (created in a
  // loop) share their type feedback and optimized code, reading one unit slowed the others (3x on
  // `quarter`).
  get y(): number {
    return fieldsOf(this)[0]!;
  }

  get M(): number {
    return fieldsOf(this)[1]!;
  }

  get D(): number {
    return fieldsOf(this)[2]!;
  }

  get h(): number {
    return fieldsOf(this)[3]!;
  }

  get m(): number {
    return fieldsOf(this)[4]!;
  }

  get s(): number {
    return fieldsOf(this)[5]!;
  }

  get ms(): number {
    return fieldsOf(this)[6]!;
  }

  get d(): number {
    return fieldsOf(this)[7]!;
  }

  // NOTE: The unit accessors are generated onto the prototype below the class.
  declare readonly millisecond: yuga.Yuga["millisecond"];
  declare readonly second: yuga.Yuga["second"];
  declare readonly minute: yuga.Yuga["minute"];
  declare readonly hour: yuga.Yuga["hour"];
  declare readonly day: yuga.Yuga["day"];
  declare readonly week: yuga.Yuga["week"];
  declare readonly date: yuga.Yuga["date"];
  declare readonly month: yuga.Yuga["month"];
  declare readonly quarter: yuga.Yuga["quarter"];
  declare readonly year: yuga.Yuga["year"];

  /**
   * NOTE: The quarter is computed on access since it is rarely used (the week is cached, see `w`).
   */
  get q(): number {
    // NOTE: perf, no `%`: once it has seen the `NaN` of an invalid instance, V8 computes it on
    // doubles, a call into C (~2 ns). A division and a floor stay a couple of instructions.
    // `NaN` stays `NaN` when invalid.
    return Math.floor(fieldsOf(this)[1]! / 3) + 1;
  }

  /**
   * The ISO week of the year (weeks start on Monday, the first week contains January 4th).
   */
  get w(): number {
    // NOTE: perf, cached on first read (luxon's `possiblyCachedWeekData`), the arithmetic costs
    // more than a getter. It's the ISO week of the ISO date, so it holds in every locale and
    // calendar. Every new instance starts without it, a clone too (see `clone`).
    return ((<Writable>(<unknown>this)).$w ??= weekOfYear(this, 1, 4));
  }

  // NOTE: perf, `create` builds instances with this constructor too (an epoch instead of a config):
  // instances from `new` and from `Object.create` have different hidden classes, which turns every
  // property load on them polymorphic.
  constructor(config: yuga.Config);
  /**
   * @internal
   */
  constructor(
    epoch: number,
    zone: string | undefined,
    localeName?: string,
    chronology?: string,
    temporal?: Temporal.ZonedDateTime | null
  );
  constructor(
    config: yuga.Config | number,
    zone?: string,
    localeName?: string,
    chronology?: string,
    temporal?: Temporal.ZonedDateTime | null
  ) {
    const instance = <Writable>(<unknown>this);
    const { $, s } = classOf(this);

    if (typeof config === "number") {
      instance.$e = config;
      instance.$z = zone;
      instance.$l = localeName ?? s.l;
      instance.$k = chronology ?? $.calendar.id;
      instance.$d = temporal;
      instance.$c = $.calendar.fields?.(instance);
      instance.$w = undefined;

      return;
    }

    zone = $.zone(config);
    const { parsable } = config;

    // NOTE: The fields are assigned in the same order everywhere, instances share a single shape. An
    // unknown time zone (`""`, see `zoneIdOf`) is an invalid instance in the default one.
    instance.$e = zone === "" ? NaN : $.parse(config, zone);
    instance.$z = zone === "" ? s.z : zone;
    instance.$l = localeNameOf(config, s.l);
    // NOTE: The global chronology, ISO without `yugajs/addons/chronology`, whose `fields` hook
    // reads the config's (see `yuga.$.calendar`).
    instance.$k = $.calendar.id;
    // NOTE: A parsed zoned date time in the same time zone is its own cache, when it's the same
    // value the cache would hold: ISO calendar, whole milliseconds.
    instance.$d = isYuga(parsable)
      ? parsable.$z === zone
        ? (<Writable>parsable).$d
        : undefined
      : parsable instanceof Temporal.ZonedDateTime &&
          parsable.timeZoneId === zone &&
          parsable.calendarId === "iso8601" &&
          !parsable.microsecond &&
          !parsable.nanosecond
        ? parsable
        : undefined;
    instance.$c = $.calendar.fields?.(instance, config);
    instance.$w = undefined;
  }

  /**
   * Creates an instance straight from epoch milliseconds (`NaN` for invalid) in a time zone
   * (`undefined` for the system's), skipping parsing. This is how every method that returns a new
   * instance creates it.
   *
   * @param localeName - The name of a registered locale, the global locale by default.
   * @param chronology - The calendar (Temporal's id), the global chronology by default (ISO without
   *   `yugajs/addons/chronology`).
   * @param temporal - The zoned date time of the same epoch and time zone if one was already built,
   *   it becomes the `$T` cache.
   */
  declare static create: (
    epoch: number,
    zone: string | undefined,
    localeName?: string,
    chronology?: string,
    temporal?: Temporal.ZonedDateTime | null
  ) => yuga.Yuga;

  clone(): yuga.Yuga {
    // NOTE: Copying the caches skips the cascade, instances are immutable so they still match.
    // NOTE: The week isn't copied (`$w`), it costs `clone` and `locale` a load and a store for a
    // rare second read.
    const instance = <Writable>(
      classOf(this).create(this.$e, this.$z, this.$l, this.$k, (<Writable>(<unknown>this)).$d)
    );

    instance.$c = (<Writable>(<unknown>this)).$c;

    return instance;
  }

  get(): string;
  get(unit: yuga.Unit): number;
  get(uglyUnit?: yuga.Unit): string | number {
    if (isUndefined(uglyUnit)) return this.toString();

    const unit = shortUnit(uglyUnit);
    const index = fieldIndex(unit);

    // NOTE: perf, a keyed load of an accessor with a varying key is slow, the cached fields are read
    // by index. `w` and `q` go through their property, an unknown unit is `NaN`.
    return index < 0 ? (unit ? this[unit] : NaN) : fieldsOf(this)[index]!;
  }

  // NOTE: The value is optional for the object form addons add (`set({ hour: 1 })`), the class
  // must stay assignable to the interface once they add overloads.
  set(uglyUnit: yuga.Unit, value?: number): yuga.Yuga {
    if (!this.$v) return this;

    // NOTE: perf, units pay one `typeof`, objects go through `setBy` (the same as `add`). An object
    // without a handler is read as a unit below, as it was.
    const handled = typeof uglyUnit === "object" && setBy(this, uglyUnit);

    if (handled) return handled;

    const unit = shortUnit(uglyUnit);

    // NOTE: A bigint is its number, a value that isn't one (a symbol) is `NaN`, an invalid instance.
    value = toNumber(value);

    // NOTE: Moving by the difference is the same as setting: fractional weeks are rounded the same
    // as Day.js's `add` (and Moment.js's above 0), months and years are truncated the same as
    // `Date#setMonth` and `Date#setFullYear` and clamp the date to the end of the month
    // (Jan 31 -> Feb 29). A quarter keeps the month within it, the same as Day.js's `quarterOfYear`
    // and Moment.js.
    //
    // The wall clock keeps the instance's offset when it is still valid (Temporal's `with`), see
    // `fromWall`.
    if (unit === "w" || unit === "M" || unit === "y" || unit === "q") {
      return derive(this, valueOfAdd(this, value! - this[unit], unit, true));
    }

    // NOTE: perf, whole numbers of a unit shorter than a month inside one offset window move the
    // epoch by the difference, the same as the wall clock (the instance's offset is kept).
    const size = unit === "D" ? 864e5 : lengths[unit];

    if (size && Number.isInteger(value)) {
      const epoch = this.$e + (value! - this[unit]) * size;

      if (sameWindow(this, epoch, epoch, 0)) return derive(this, epoch);
    }

    const wall = wallOf(this);

    if (unit === "d") {
      // NOTE: Moves within the current Sunday to Saturday week.
      wall[2] += value! - this.d;
    } else if (unit in classOf(this).$.wall) {
      // NOTE: Out of range values overflow the same as `Date`'s setters (`date(32)`, `hour(25)`).
      wall[classOf(this).$.wall[<keyof yuga.Utils["wall"]>unit]] = value!;
    } else {
      // NOTE: An unknown unit.
      return derive(this, NaN);
    }

    return derive(this, wallEpoch(this, wall, this.$z, this));
  }

  // NOTE: perf, numbers pay one `typeof`, objects go through `shiftBy`.
  add(value: number, unit?: yuga.Unit): yuga.Yuga {
    // NOTE: perf, an invalid instance is immutable and every result is invalid, the same as `set`.
    return !this.$v
      ? this
      : typeof value === "object"
        ? shiftBy(this, value, unit, 1)
        : derive(this, valueOfAdd(this, value, unit));
  }

  subtract(value: number, unit?: yuga.Unit): yuga.Yuga {
    return !this.$v
      ? this
      : typeof value === "object"
        ? shiftBy(this, value, unit, -1)
        : derive(this, valueOfAdd(this, -toNumber(value), unit));
  }

  startOf(unit: yuga.Unit | "isoWeek"): yuga.Yuga {
    return derive(this, boundsOfUnit(this, unit, 1)[0]);
  }

  endOf(unit: yuga.Unit | "isoWeek"): yuga.Yuga {
    return derive(this, boundsOfUnit(this, unit, 2)[1]);
  }

  isBefore(that: yuga.Parsable, unit?: yuga.Unit | "isoWeek"): boolean {
    return boundsOfUnit(this, unit, 2)[1] < classOf(this).$.epoch(that);
  }

  isSameOrBefore(that: yuga.Parsable, unit?: yuga.Unit | "isoWeek"): boolean {
    return boundsOfUnit(this, unit, 1)[0] <= classOf(this).$.epoch(that);
  }

  isSame(that: yuga.Parsable, unit?: yuga.Unit | "isoWeek"): boolean {
    const epoch = classOf(this).$.epoch(that);
    const short = unit && shortUnit(unit);

    // NOTE: perf, years and quarters compare the fields of the epoch in the instance's time zone:
    // their bounds are two wall clocks to resolve, across a transition half of the time. Near the
    // ends of the range a bound can be past it (invalid, so nothing is the same), as below.
    if ((short === "y" || short === "q") && Math.abs(this.$e) < 8.6e15 && !hasCalendar(this)) {
      const [year, month] = fieldsAt(epoch, this.$z);

      return year === this.y && (short === "y" || ~~(month! / 3) === ~~(this.M / 3));
    }

    const [start, end] = boundsOfUnit(this, unit, 3);

    return start <= epoch && epoch <= end;
  }

  isSameOrAfter(that: yuga.Parsable, unit?: yuga.Unit | "isoWeek"): boolean {
    return classOf(this).$.epoch(that) <= boundsOfUnit(this, unit, 2)[1];
  }

  isAfter(that: yuga.Parsable, unit?: yuga.Unit | "isoWeek"): boolean {
    return classOf(this).$.epoch(that) < boundsOfUnit(this, unit, 1)[0];
  }

  isValid(): this is yuga.Yuga.Valid {
    return this.$v;
  }

  diff(that?: yuga.Parsable, unit?: yuga.Unit, options?: boolean | yuga.DiffOptions): number {
    const other = isYuga(that) ? that : classOf(this).f(that);

    // NOTE: In the zone and chronology of this one.
    return diff(
      this,
      other.$z === this.$z && other.$k === this.$k ? other : derive(this, other.$e),
      unit,
      options
    );
  }

  format(template?: string): string {
    // NOTE: The same as Day.js's `utc` plugin and Moment.js, UTC is "Z" rather than "+00:00". A
    // template that isn't a string is the default.
    const result = classOf(this).g(
      this,
      (typeof template === "string" && template) ||
        (this.$z === "UTC" ? "YYYY-MM-DDTHH:mm:ss[Z]" : classOf(this).$.format),
      localeOf(this)
    );

    // NOTE: Tokens that format again (`LT`, `L`…) use the formatter they're given, not this method,
    // so only the outermost result goes through `postformat`.
    return classOf(this).$.postformat?.(result, this) ?? result;
  }

  locale(): string;
  locale<W extends number = yuga.Weekday, Y extends number = 1 | 2 | 3 | 4 | 5 | 6 | 7>(
    preset: string | yuga.LocaleInput<W, Y>,
    object?: yuga.LocaleInput<W, Y>
  ): yuga.Yuga;
  locale(preset?: string | yuga.Locale, object?: yuga.Locale): string | yuga.Yuga {
    if (!preset) return this.$l;

    const instance = <Writable>this.clone();

    // NOTE: An unknown locale keeps the current one, the same as Day.js. The language only, the
    // chronology (and the fields in it) stays.
    instance.$l = locale(preset, object) ?? this.$l;

    return instance;
  }

  tz(): string;
  tz(zone: string, keepLocalTime?: boolean): yuga.Yuga;
  tz(zone?: string, keepLocalTime?: boolean): string | yuga.Yuga {
    if (isUndefined(zone)) return this.$z ?? systemZoneId();

    const id = zoneIdOf(zone);

    // NOTE: An unknown time zone is an invalid instance.
    return id ? move(this, id, keepLocalTime) : derive(this, NaN);
  }

  utc(keepLocalTime?: boolean): yuga.Yuga {
    // NOTE: perf, a known time zone, not looked up.
    return move(this, "UTC", keepLocalTime);
  }

  local(keepLocalTime?: boolean): yuga.Yuga {
    return move(this, undefined, keepLocalTime);
  }

  isUTC(): boolean {
    return this.$z === "UTC";
  }

  offsetName(type?: "short" | "long"): string {
    return this.$v ? zoneNameOf(this, type === "long") : "Invalid Date";
  }

  daysInMonth(): number {
    const fields = fieldsOf(this);

    // NOTE: `NaN` when invalid.
    return daysInMonth(fields[0]!, fields[1]!);
  }

  utcOffset(): number;
  utcOffset(offset: number | string, keepLocalTime?: boolean): yuga.Yuga;
  utcOffset(offset?: number | string, keepLocalTime?: boolean): number | yuga.Yuga {
    // NOTE: Rounded to 15 minutes the same as Day.js, `+ 0` turns the `-0` of UTC into `0`. perf, the
    // setter is apart so the getter stays small enough for V8 to inline.
    return isUndefined(offset)
      ? -Math.round(-secondsOf(this) / 900) * 15 + 0
      : withOffset(this, offset, keepLocalTime);
  }

  unix(): number {
    return Math.floor(this.valueOf() / 1e3);
  }

  toDate(): Date {
    return new Date(this.valueOf());
  }

  toTemporal(): Temporal.ZonedDateTime | null {
    return this.$T;
  }

  toInstant(): Temporal.Instant | null {
    return this.$v ? Temporal.Instant.fromEpochMilliseconds(this.$e) : null;
  }

  toPlainDate(): Temporal.PlainDate | null {
    return this.$v ? new Temporal.PlainDate(this.y, this.M + 1, this.D) : null;
  }

  toJSON(): string | null {
    return this.$v ? this.toISOString() : null;
  }

  toISOString(keepOffset?: boolean): string {
    // NOTE: At the offset in whole minutes, the wall clock moves by it so the string is the same
    // moment (Moment.js's). Apart from the UTC string, which is the hot path.
    if (keepOffset && this.$v) {
      const minutes = Math.trunc(secondsOf(this) / 60);

      return (
        classOf(this)
          .create(this.$e + minutes * 6e4, "UTC")
          .toISOString()
          .slice(0, -1) + offsetString(minutes, ":")
      );
    }

    const epoch = this.$e;
    const day = Math.floor(epoch / 864e5);
    const time = epoch - day * 864e5;

    // NOTE: perf, `Date#toISOString` is slow in V8. The date of the last day is cached and the time
    // is plain arithmetic. Invalid instances are "Invalid Date" (`Date` and Day.js throw a
    // `RangeError`).
    if (day !== isoDay) {
      const [year, month, date] = <Fields>fieldsAt(epoch, "UTC");

      if (year !== year) return "Invalid Date";

      isoDay = day;
      isoDate = `${isoYear(year)}-${pad(month + 1)}-${pad(date)}`;
    }

    return `${isoDate}T${pad(~~(time / 36e5))}:${pad(~~(time / 6e4) % 60)}:${pad(~~(time / 1e3) % 60)}.${pad(time % 1e3, 3)}Z`;
  }

  toString(): string {
    const zone = this.$z;

    // NOTE: `Date` already formats the system's time zone (and "Invalid Date").
    if (isUndefined(zone) || !this.$v) return this.toDate().toString();

    const [y, M, D, h, m, s, , d, seconds] = fieldsOf(this);

    // NOTE: Built from the cached fields and offset, a `Date` shifted by the offset can leave its
    // range near the ends (±8.64e15). Years are signed and padded the same as `Date#toString`.
    return `${en.weekdays[d!]!.slice(0, 3)} ${en.months[M!]!.slice(0, 3)} ${pad(D!)} ${y! < 0 ? "-" : ""}${pad(Math.abs(y!), 4)} ${pad(h!)}:${pad(m!)}:${pad(s!)} GMT${offsetString(seconds! / 60, "")} (${zoneNameOf(this, true)})`;
  }

  toUTCString(): string {
    // NOTE: perf, built from the UTC fields instead of through a `Date`. Years are signed and padded
    // the same as `Date#toUTCString`, and invalid instances are "Invalid Date".
    const [y, M, D, h, m, s, , d] = fieldsAt(this.$e, "UTC");

    if (y! !== y!) return "Invalid Date";

    return `${en.weekdays[d!]!.substring(0, 3)}, ${pad(D!)} ${en.months[M!]!.substring(0, 3)} ${y! < 0 ? "-" : ""}${pad(Math.abs(y!), 4)} ${pad(h!)}:${pad(m!)}:${pad(s!)} GMT`;
  }

  valueOf(): number {
    return this.$e;
  }
}

const prototype: yuga.Mutable = Yuga.prototype;

prototype.$isYugaClass = true;

// NOTE: How `console.log` and `util.inspect` print instances in Node.js (`Yuga<2024-05-15T10:20:30.040-04:00
// America/New_York>`), assigned here since the key isn't a `unique symbol` TypeScript can declare.
(<Record<symbol, unknown>>prototype)[Symbol.for("nodejs.util.inspect.custom")] = function (
  this: yuga.Yuga
) {
  return `Yuga<${this.$v ? classOf(this).g(this, "YYYY-MM-DDTHH:mm:ss.SSSZ", en) : "Invalid Date"} ${this.tz()}>`;
};

// NOTE: perf, the setter of every accessor is its own function, called from a slot of a list. V8
// folds a call into the function that makes it, so `this.set(...)` made the accessors' optimized code
// (recompiled once a setter ran) carry `set` and everything it calls, 800 bytes of bytecode. Callers
// then stopped inlining the getters (`hour()` 20% slower in a loop, once `hour(5)` had run). A call through
// a slot of a list has no known target, so the accessors keep to their own few bytes, and each setter
// still folds `set` with its unit as a constant.
const setters: Array<(this: Yuga, value?: number) => yuga.Yuga> = [
  function (value) {
    return this.set("ms", value);
  },
  function (value) {
    return this.set("s", value);
  },
  function (value) {
    return this.set("m", value);
  },
  function (value) {
    return this.set("h", value);
  },
  function (value) {
    return this.set("d", value);
  },
  function (value) {
    return this.set("w", value);
  },
  function (value) {
    return this.set("D", value);
  },
  function (value) {
    return this.set("M", value);
  },
  function (value) {
    return this.set("q", value);
  },
  function (value) {
    return this.set("y", value);
  },
];

prototype.millisecond = function (this: yuga.Yuga, value?: number) {
  return isUndefined(value) ? fieldsOf(this)[6] : setters[0]!.call(this, value);
} as never;
prototype.second = function (this: yuga.Yuga, value?: number) {
  return isUndefined(value) ? fieldsOf(this)[5] : setters[1]!.call(this, value);
} as never;
prototype.minute = function (this: yuga.Yuga, value?: number) {
  return isUndefined(value) ? fieldsOf(this)[4] : setters[2]!.call(this, value);
} as never;
prototype.hour = function (this: yuga.Yuga, value?: number) {
  return isUndefined(value) ? fieldsOf(this)[3] : setters[3]!.call(this, value);
} as never;
prototype.day = function (this: yuga.Yuga, value?: number) {
  return isUndefined(value) ? fieldsOf(this)[7] : setters[4]!.call(this, value);
} as never;
prototype.week = function (this: yuga.Yuga, value?: number) {
  return isUndefined(value) ? this.w : setters[5]!.call(this, value);
} as never;
prototype.date = function (this: yuga.Yuga, value?: number) {
  return isUndefined(value) ? fieldsOf(this)[2] : setters[6]!.call(this, value);
} as never;
prototype.month = function (this: yuga.Yuga, value?: number) {
  return isUndefined(value) ? fieldsOf(this)[1] : setters[7]!.call(this, value);
} as never;
prototype.quarter = function (this: yuga.Yuga, value?: number) {
  return isUndefined(value) ? this.q : setters[8]!.call(this, value);
} as never;
prototype.year = function (this: yuga.Yuga, value?: number) {
  return isUndefined(value) ? fieldsOf(this)[0] : setters[9]!.call(this, value);
} as never;

// NOTE: The addons made by `defineAddon`, so `augment` can leave them alone.
const addons = new WeakSet<object>();

// NOTE: The holders of the methods of core's class that addons wrap (`yuga.$.previous`).
const coreMethods: Record<string, { f: Function }> = Object.create(null);
const methodsOf = (Class: typeof Yuga) => <Record<string, Function>>(<unknown>Class.prototype);

// NOTE: Whether the escape hatch warning was logged already, once per process.
let isAugmentWarned = false;

// NOTE: Changes core's class and the root factory, so every factory sees it (a factory's class
// extends core's). A function that throws is caught and reported, and the rest still run. An
// addon is skipped, `defineAddon` made it for `with`.
const augment = (...args: unknown[]): void => {
  // NOTE: Development only, and never a throw: `process.env.NODE_ENV` is written the way bundlers
  // replace it (the same as `fromIntl`'s warning), a runtime without `process` has no warning, and a
  // production bundle has no code of any warning left. `warn` is taken apart so the bundle has no
  // `console.` call.
  try {
    const last = args[args.length - 1];

    if (
      // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
      process.env.NODE_ENV !== "production" &&
      !isAugmentWarned &&
      (typeof last === "function" ? undefined : <yuga.AugmentOptions | null>last)?.warn !== false
    ) {
      const { warn } = console;

      isAugmentWarned = true;
      warn(
        "yugajs: `augment` is an escape hatch that changes every factory, install addons with `with`."
      );
    }
  } catch {}

  for (const fn of args) {
    if (typeof fn !== "function" || addons.has(fn)) continue;

    const report = (error: unknown) => {
      try {
        if (
          // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
          process.env.NODE_ENV !== "production"
        ) {
          const { warn } = console;

          warn("yugajs: a function of `augment` threw.", fn, error);
        }
      } catch {}
    };

    try {
      // NOTE: A promise that rejects is reported the same, not left unhandled.
      Promise.resolve(fn(Yuga, yuga)).catch(report);
    } catch (error) {
      report(error);
    }
  }

  // NOTE: Addons that wrap a method of core's class see the new one.
  for (const name in coreMethods) coreMethods[name]!.f = methodsOf(Yuga)[name]!;
};

/**
 * Makes a factory on its own class (a subclass of core's, or core's own for the root), with its own
 * hooks, settings and format tokens.
 *
 * @param parent - The factory it's made from by `with`, its settings are copied.
 */
const make = (Class: typeof Yuga, parent?: typeof Yuga): yuga.Factory => {
  const settings: Settings = { ...(parent?.s ?? { l: "en", z: undefined }) };
  const { format, formatToken } = createFormat();
  const $ = createUtils(settings, formatToken);
  const { parse: coreParse, zone: coreZone } = $;

  // NOTE: The default chronology (`yuga.chronology(id)`, a locale tag with a calendar) is a setting
  // too, the addons installed again never see the parent's.
  if (parent) $.calendar.id = parent.$.calendar.id;

  /**
   * The epoch of a parsable without creating an instance, `undefined` for a number, a `Date` or
   * nothing (now) in the default time zone and the locale of the factory.
   *
   * NOTE: perf, skips the config object (and 3 function calls) a parsable like this doesn't need.
   * Only while `yuga.$.parse` and `yuga.$.zone` are the core's, otherwise it takes the way a
   * wrapped one can see. The hooks (`zoneOf`, `parseString`...) only see strings, they never see
   * such a parsable.
   */
  const plainEpoch = (parsable: yuga.Parsable | undefined): number | undefined =>
    $.parse === coreParse && $.zone === coreZone
      ? typeof parsable === "number"
        ? timeClip(parsable)
        : parsable instanceof Date
          ? parsable.getTime()
          : isUndefined(parsable)
            ? Date.now()
            : undefined
      : undefined;

  const plain = (parsable: yuga.Parsable | undefined): yuga.Yuga | undefined => {
    const epoch = plainEpoch(parsable);

    return isUndefined(epoch) ? epoch : new Class(epoch, settings.z);
  };

  /**
   * An instance of a format (`yuga(value, format, locale?, strict?)`), in UTC for `yuga.utc`. The
   * format (or list of formats) and strictness are read by `yuga.$.parseFormatted`
   * (`yugajs/addons/custom-parse-format`), strings with a format are invalid without it.
   *
   * NOTE: `yuga(value, format, strict)` has no locale.
   */
  const build = (
    parsable: yuga.Parsable | undefined,
    template: string | readonly string[] | undefined,
    preset: string | yuga.Locale | boolean | undefined,
    strict: boolean | undefined,
    utc?: boolean
  ): yuga.Yuga =>
    new Class({
      parsable,
      format: template,
      locale: typeof preset === "boolean" ? undefined : preset,
      strict: preset === true || strict,
      utc,
    });

  const yuga = <yuga.Factory>(
    ((
      parsable?: yuga.Parsable,
      options?: string | readonly string[] | yuga.Options,
      preset?: string | yuga.Locale | boolean,
      strict?: boolean
    ): yuga.Yuga =>
      typeof options === "object" && !Array.isArray(options)
        ? new Class({ ...options, parsable })
        : ((isUndefined(options) && isUndefined(preset) ? plain(parsable) : undefined) ??
          build(parsable, options, preset, strict)))
  );

  // NOTE: A factory made by `with` finds the members `augment` adds to the root one, its own win.
  if (parent) Object.setPrototypeOf(yuga, Yuga.f);

  Class.$ = yuga.$ = $;
  Class.s = settings;
  Class.f = yuga;
  Class.g = format;
  Class.a = [];
  Class.create = (epoch, zone, localeName, chronology, temporal) =>
    new Class(epoch, zone, localeName, chronology, temporal);

  // NOTE: The method an addon wraps. Core's is one holder for every factory, `augment` refreshes it
  // (perf, a keyed read of core's prototype in each call was 2x slower), the one another addon set
  // before stays.
  $.previous = (name) =>
    Object.hasOwn(Class.prototype, name)
      ? { f: methodsOf(Class)[name]! }
      : (coreMethods[name] ??= { f: methodsOf(Yuga)[name]! });

  // NOTE: The same for addons (`yuga.$.epoch`), core calls its own.
  $.epoch = (that: yuga.Parsable): number =>
    isYuga(that)
      ? that.$e
      : (plainEpoch(that) ?? $.parse({ parsable: that }, $.zone({ parsable: that })));

  yuga.isYuga = isYuga;
  yuga.augment = augment;

  yuga.with = <yuga.Factory["with"]>(<unknown>((...args: unknown[]) => {
    // NOTE: `with(addon, config)` or any number of addons, a config is never a function.
    const pairs = <[Addon<never>, unknown][]>(
      (args.length === 2 && typeof args[1] !== "function" ? [args] : args.map((addon) => [addon]))
    );
    const installs = [...Class.a];
    const visited = new Set<unknown>();
    let changed = false;

    // NOTE: A dependency first, one that's installed already (with any config) stays as it is. It
    // never throws: what isn't a function, a dependency list that isn't a list and an addon met
    // twice (a cycle) are skipped.
    const add = (addon: Addon<never>, config?: unknown, isDependency?: boolean) => {
      if (typeof addon !== "function" || visited.has(addon)) return;

      visited.add(addon);

      const at = installs.findIndex(([installed]) => installed === addon);

      if (at < 0) {
        const { dependencies } = addon;

        for (const dependency of Array.isArray(dependencies) ? dependencies : [])
          add(dependency, undefined, true);
        installs.push([addon, config]);
        changed = true;
      } else if (!isDependency && installs[at]![1] !== config) {
        installs[at] = [addon, config];
        changed = true;
      }
    };

    for (const [addon, config] of pairs) add(addon, config);

    if (!changed) return yuga;

    // NOTE: Every factory is a subclass of core's own class with its list installed again, the
    // parent's then the new ones, so the prototype chain stays 2 deep and nothing wraps twice.
    //
    // NOTE: An addon that throws (a class, `Map`, a bug) is left out, and the factory is made again
    // without it (a throw leaves what it assigned before it: methods, hooks), so the result holds
    // nothing of it. Its dependencies stay installed. Each round drops one, so it ends.
    let list = installs;

    for (;;) {
      const Child = class extends Yuga {};
      const child = make(Child, Class);
      let thrower = -1;

      Child.a = list;

      for (const [at, [addon, config]] of list.entries()) {
        try {
          addon(<never>config, Child, child);
        } catch (error) {
          thrower = at;

          try {
            if (
              // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
              process.env.NODE_ENV !== "production"
            ) {
              const { warn } = console;

              warn(
                `yugajs: ${addon.name ? `"${addon.name}"` : "an addon"} threw when installed, it is left out of \`with\`.`,
                addon,
                error
              );
            }
          } catch {}

          break;
        }
      }

      if (thrower < 0) {
        return list.length === Class.a.length && list.every((entry, at) => entry === Class.a[at])
          ? yuga
          : child;
      }

      list = list.filter((_, at) => at !== thrower);
    }
  }));

  // NOTE: A number first, a BigInt (Day.js's `bigIntSupport`) can't be multiplied by a number. It
  // stays in core: without it `yuga.unix(1n)` would throw, and `yuga(1n)` needs `yugajs/addons/inputs`.
  yuga.unix = (timestamp: number | bigint) =>
    plain(toNumber(timestamp) * 1e3) ?? new Class({ parsable: toNumber(timestamp) * 1e3 });

  yuga.tz = Object.assign(
    (parsable: yuga.Parsable, formatOrZone?: string, zone?: string) =>
      new Class({
        parsable,
        format: zone && formatOrZone,
        zone: zone ?? formatOrZone,
      }),
    {
      guess: systemZoneId,
      setDefault: (zone?: string) => setDefaultZone(settings, zone),
    }
  ) as yuga.Factory["tz"];

  yuga.utc = (
    parsable?: yuga.Parsable,
    template?: string | readonly string[],
    preset?: string | yuga.Locale | boolean,
    strict?: boolean
  ) => build(parsable, template, preset, strict, true);

  yuga.locale = <yuga.Factory["locale"]>(
    ((preset?: string | yuga.Locale, object?: yuga.Locale, isLocal?: boolean) => {
      if (!preset) return settings.l;

      const name = locale(preset, object);

      return isLocal ? name : (settings.l = name ?? settings.l);
    })
  );

  yuga.locales = yuga.Ls = locales;

  yuga.en = en;

  return yuga;
};

const yuga: yuga.Factory = make(Yuga);

declare const idsOf: unique symbol;

declare namespace yuga {
  /**
   * What makes the compiler compare the types of two factories member by member. The ids are in
   * what a member takes and what it returns, which it reads as invariant (an instance of a factory
   * with addons wouldn't go where a plain `Yuga` is expected). A mapped type over the ids marks
   * them as not reliably measured, so it falls back to comparing the members.
   */
  export type IdsOf<Ids extends string> = { [Id in Ids]?: never };

  export interface YugaMembers<Ids extends string = never> extends Fields<Ids> {
    readonly [idsOf]?: IdsOf<Ids>;

    /**
     * Get the current millisecond.
     */
    millisecond(): number;
    millisecond(value: number): Yuga<Ids>;

    second(): number;
    second(value: number): Yuga<Ids>;

    minute(): number;
    minute(value: number): Yuga<Ids>;

    hour(): number;
    hour(value: number): Yuga<Ids>;

    day(): number;
    day(value: number): Yuga<Ids>;

    /**
     * Get the ISO week of the year (weeks start on Monday, the first week contains January 4th), or
     * set it.
     *
     * NOTE: Not Day.js's `weekOfYear`, which is the week of the locale
     * (`dayjs("2023-01-01").week()` is 1, `yuga("2023-01-01").week()` is 52). With
     * `yugajs/addons/weeks`, `format("w")` is the locale's week while `week()` stays the ISO week,
     * the same as `format("W")`.
     */
    week(): number;
    week(value: number): Yuga<Ids>;

    date(): number;
    date(value: number): Yuga<Ids>;

    month(): number;
    month(value: number): Yuga<Ids>;

    quarter(): number;
    quarter(value: number): Yuga<Ids>;

    year(): number;
    year(value: number): Yuga<Ids>;

    /**
     * Creates a clone of the current `Yuga` class.
     *
     * NOTE: Yuga doesn't support mutability, this function is ported from `Moment.js` & `Day.js`.
     * While `Day.js` does default to immutability, plugins such as `badMutable` allow it, `Yuga`
     * does not provide such addons.
     */
    clone(): Yuga<Ids>;

    /**
     * Get the string value of the class.
     *
     * Equivalent to yuga().toString()
     */
    get(): string;
    /**
     * Get the numeric value of the provided unit.
     *
     * NOTE: Equivalent to yuga()[unit](). `NaN` for an unknown unit (see `Unit`).
     *
     * @param { Unit } unit - The unit of the desired value to get.
     */
    get(unit: Unit): number;

    /**
     * Set the numeric value of the provided unit.
     *
     * NOTE: Equivalent to `yuga()[unit](value)`.
     *
     * In the repeated hour of a DST fall back the instance's offset is kept when it's valid for the
     * new wall clock (`set("minute", 0)` of the second 01:30 is the second 01:00), the same as
     * Temporal's `with` and Luxon. Other wall clocks the time zone repeats are the earlier offset,
     * and ones it skips move forward.
     *
     * NOTE: An unknown unit, or a value that isn't a number (a bigint is its number), is an invalid
     * instance.
     *
     * @param { Unit } unit - The unit of the desired value to set.
     * @param { Number } value - The new value.
     */
    set(unit: Unit, value: number): Yuga<Ids>;

    /**
     * Adds an amount of a unit (milliseconds by default), Day.js's `add`.
     *
     * - `y`, `Q` and `M` move the wall clock and clamp the date to the end of the month (Jan 31 + 1
     *   month is Feb 29 in 2024), fractions are truncated.
     * - `w` and `d` (or `D`) move the wall clock by whole days (fractions are rounded), keeping the
     *   time of day across DST.
     * - `h`, `m`, `s` and `ms` are absolute time (an hour across DST is 60 minutes later).
     *
     * NOTE: Units are case-insensitive. Lowercase `q` is a quarter (Day.js adds milliseconds). An
     * unknown unit (Day.js adds milliseconds), or a value that isn't a number (a bigint is its
     * number), is an invalid instance.
     *
     * @example
     *   yuga("2024-01-31").add(1, "month"); // 2024-02-29
     */
    add(value: number, unit?: Unit): Yuga<Ids>;

    /**
     * Subtracts an amount of a unit, `add` with the value negated.
     *
     * @example
     *   yuga("2024-03-31").subtract(1, "M"); // 2024-02-29
     */
    subtract(value: number, unit?: Unit): Yuga<Ids>;

    /**
     * The start of a unit in the instance's time zone (`startOf("month")` is the 1st at 00:00).
     *
     * - `"week"` starts on the `weekStart` of the instance's locale (Sunday for `en`, Monday for
     *   `en-gb`), `"isoWeek"` always starts on Monday.
     * - Calendar units are wall-clock midnights, a midnight the time zone skips moves forward.
     * - `h`, `m` and `s` round the wall clock down, Temporal's `round` with `"floor"`: they keep the
     *   instance's offset when it's valid (the repeated hour of a DST fall back starts at its own
     *   01:00, the same as Moment.js), and start at the top of the wall-clock hour across a
     *   30-minute offset change (Lord Howe).
     *
     * NOTE: Milliseconds and a missing unit return the same moment, an unknown unit is an invalid
     * instance (Day.js returns the same moment), and the comparisons by unit (`isSame`…) are
     * `false` with one.
     *
     * NOTE: In an hour a DST gap only partly skips (Chatham, Lord Howe), the transition bounds the
     * hour, so the hour is shorter: Moment.js and Day.js floor the wall clock and add an hour.
     */
    startOf(unit: Unit | "isoWeek"): Yuga<Ids>;

    /**
     * The end of a unit, the start of the next one minus 1 ms (`endOf("day")` is 23:59:59.999).
     *
     * NOTE: In an hour a DST gap only partly skips (Chatham, Lord Howe), the transition bounds the
     * hour, so the hour is shorter: Moment.js and Day.js floor the wall clock and add an hour.
     *
     * @see startOf
     */
    endOf(unit: Unit | "isoWeek"): Yuga<Ids>;

    /**
     * Checks if the instance is before a parsable, with a unit: if the end of the instance's unit
     * is before it (`isBefore(x, "day")` is true when `x` is on a later day).
     *
     * NOTE: The unit is in the instance's time zone and locale (see `startOf`).
     */
    isBefore(that: Parsable<Ids>, unit?: Unit | "isoWeek"): boolean;

    /**
     * Checks if the instance is the same as or before a parsable (by unit, see `isBefore`).
     */
    isSameOrBefore(that: Parsable<Ids>, unit?: Unit | "isoWeek"): boolean;

    /**
     * Checks if the instance is the same moment as a parsable, with a unit: if the parsable is
     * within the instance's unit (`isSame(x, "week")` is the same Sunday to Saturday week in
     * `en`).
     *
     * NOTE: The unit is in the instance's time zone and locale (see `startOf`).
     */
    isSame(that: Parsable<Ids>, unit?: Unit | "isoWeek"): boolean;

    /**
     * Checks if the instance is the same as or after a parsable (by unit, see `isAfter`).
     */
    isSameOrAfter(that: Parsable<Ids>, unit?: Unit | "isoWeek"): boolean;

    /**
     * Checks if the instance is after a parsable, with a unit: if the parsable is before the start
     * of the instance's unit.
     *
     * NOTE: The unit is in the instance's time zone and locale (see `startOf`).
     */
    isAfter(that: Parsable<Ids>, unit?: Unit | "isoWeek"): boolean;

    /**
     * Get the validity of the class, opposite of "Invalid Date" in the JS `Date` object.
     *
     * NOTE: Equivalent to `!isNaN(yuga().$e)`. A type guard: after it, the Temporal conversions and
     * `toJSON` aren't `null` (see `Yuga.Valid`).
     */
    isValid(): this is Yuga.Valid<Ids>;

    /**
     * The difference from a parsable (now when omitted) to the instance in a unit, milliseconds by
     * default. `NaN` when either is invalid (for every unit, Day.js gives `0` for months) and for
     * an unknown unit (Day.js gives milliseconds).
     *
     * By default it matches Day.js: months, quarters and years use Moment.js's month difference
     * (`2024-05-15` to `2024-01-31` is 3.48 months), days and weeks discount the change of the UTC
     * offset, and the result is truncated toward zero.
     *
     * NOTE: The parsable is compared in the instance's time zone, the same as Moment.js.
     *
     * @example
     *   yuga("2024-05-15").diff("2024-01-31", "month", true); // 3.48…
     *
     * @param options - `true` keeps the fraction (Day.js's `float`), see `DiffOptions`.
     */
    diff(that?: Parsable<Ids>, unit?: Unit, options?: boolean | DiffOptions): number;

    /**
     * Formats with a template, Day.js's `format` and the `Do` and `Q` tokens of its
     * `advancedFormat`, in the instance's locale. Text in brackets is escaped (`"[Today is]
     * dddd"`).
     *
     * - `YY YYYY M MM MMM MMMM D DD Do d dd ddd dddd H HH h hh a A m mm s ss SSS Z ZZ Q`
     * - `yugajs/addons/weeks` adds `w ww` (the week of the locale, its `weekStart` and `yearStart`)
     *   and `W WW` (the ISO week), without it they are literal text.
     * - `yugajs/addons/advanced-format` adds `X x k kk wo gggg GGGG z zzz`, and
     *   `yugajs/addons/localized-format` adds `LT LTS L LL LLL LLLL` and the short `l ll lll
     *   llll`.
     *
     * NOTE: With no template (or one that isn't a string) it is ISO 8601 with the offset
     * (`"2024-05-15T06:00:00-04:00"`, and `"…Z"` in UTC), invalid instances are the locale's
     * `invalidDate` (`"Invalid Date"`).
     *
     * NOTE: A bracket literal of more than 256 characters isn't literal, its text is formatted as
     * tokens (Day.js keeps it), and the `[` and `]` stay in the output as literal characters:
     * `format("[" + "a".repeat(300) + "]")` keeps the brackets and formats each `a` as `am`/`pm`.
     *
     * @example
     *   yuga("2024-05-15").format("dddd, MMMM Do YYYY"); // "Wednesday, May 15th 2024"
     */
    format(template?: string): string;

    /**
     * Get the name of the instance's locale (`"en"`).
     */
    locale(): string;
    /**
     * A clone in another locale, Day.js's `locale`. Names are any BCP 47 tag (built out of `Intl`)
     * or registered locales, an object registers it under the name. An unknown locale keeps the
     * current one. The language only: a calendar in the name (`"he-u-ca-hebrew"` is `"he"`) is the
     * chronology of `yugajs/addons/chronology`, ignored without it.
     *
     * NOTE: The global locale stays as is, see `yuga.locale`.
     *
     * @example
     *   yuga("2024-05-15").locale("fr").format("dddd D MMMM"); // "mercredi 15 mai"
     */
    locale<W extends number = Weekday, Y extends number = 1 | 2 | 3 | 4 | 5 | 6 | 7>(
      preset: string | LocaleInput<W, Y, Ids>,
      object?: LocaleInput<W, Y, Ids>
    ): Yuga<Ids>;

    /**
     * Get the IANA time zone of the instance (the system's when it has none of its own).
     */
    tz(): string;
    /**
     * The same moment in another time zone (an IANA name, or an offset such as `"+05:30"`).
     *
     * @example
     *   yuga("2024-05-15T10:00:00Z").tz("Asia/Tokyo").hour(); // 19
     *
     *   NOTE: An unknown time zone is an invalid instance (Day.js and Temporal throw a `RangeError`).
     *
     * @param keepLocalTime - Keep the wall clock rather than the moment (`10:00` in New York
     *   becomes `10:00` in Tokyo). In a wall clock the time zone repeats, the instance's offset is
     *   kept when the time zone has it (its own time zone is a no-op).
     */
    tz(zone: string, keepLocalTime?: boolean): Yuga<Ids>;

    /**
     * The same moment in UTC, `tz("UTC")`.
     */
    utc(keepLocalTime?: boolean): Yuga<Ids>;

    /**
     * The same moment in the system's time zone.
     *
     * @param keepLocalTime - Keep the wall clock rather than the moment. NOTE: A yugajs addition,
     *   mirroring `utc(true)` and `tz(zone, true)`.
     */
    local(keepLocalTime?: boolean): Yuga<Ids>;

    /**
     * Check if the instance is in UTC (the `"UTC"` time zone, and its names `"Etc/UTC"`,
     * `"Etc/GMT"` and `"+00:00"`).
     */
    isUTC(): boolean;

    /**
     * The name of the instance's time zone at its moment, always in `en-US` like Day.js: `"EDT"`
     * (`"short"`, the default) or `"Eastern Daylight Time"` (`"long"`).
     *
     * NOTE: `"Invalid Date"` when invalid (Day.js throws a `RangeError`). UTC instances are `"UTC"`
     * (Day.js gives the system's name).
     */
    offsetName(type?: "short" | "long"): string;

    /**
     * Get the number of days in the current month.
     *
     * NOTE: `NaN` when invalid.
     */
    daysInMonth(): number;

    /**
     * Get the offset from UTC in minutes, rounded to 15 minutes like Day.js (`-240` for New York in
     * summer).
     *
     * NOTE: `NaN` when invalid.
     */
    utcOffset(): number;
    /**
     * The same moment in a fixed offset from UTC, DST doesn't apply to it.
     *
     * @example
     *   yuga("2024-05-15T10:00:00Z").utcOffset(-240).format(); // "2024-05-15T06:00:00-04:00"
     *
     * @param offset - Minutes (`-240`), hours when 16 or less in absolute value (`-4`), or a string
     *   (`"-04:00"`, `"+0530"`, an unparsable one returns the same instance). `0` is `utc()`. An
     *   offset of a day or more, or one that isn't a number (`NaN`), is an invalid instance.
     * @param keepLocalTime - Keep the wall clock rather than the moment.
     */
    utcOffset(offset: number | string, keepLocalTime?: boolean): Yuga<Ids>;

    /**
     * Get the number of seconds since the Unix Epoch, floored.
     *
     * NOTE: Equivalent to `Math.floor(yuga().valueOf() / 1000)`.
     */
    unix(): number;

    /**
     * Formats to a Date class equivalent value of the class.
     */
    toDate(): Date;

    /**
     * The `Temporal.ZonedDateTime` of the instance (its time zone, the system's when it has none).
     *
     * NOTE: The same object as `$T`, built once. `null` when invalid.
     */
    toTemporal(): Temporal.ZonedDateTime | null;

    /**
     * The `Temporal.Instant` of the instance, `null` when invalid.
     */
    toInstant(): Temporal.Instant | null;

    /**
     * The `Temporal.PlainDate` of the instance's date in its time zone, `null` when invalid.
     */
    toPlainDate(): Temporal.PlainDate | null;

    /**
     * Serializes to the ISO 8601 string, or `null` when invalid (used by `JSON.stringify`).
     */
    toJSON(): string | null;

    /**
     * Formats to an ISO 8601 string in UTC with milliseconds (`"2024-05-15T10:00:00.000Z"`), or at
     * the instance's own offset with `keepOffset` (`"2024-05-15T12:00:00.000+02:00"`, Moment.js's
     * `toISOString(true)`).
     *
     * NOTE: Equivalent to `yuga().toDate().toISOString()`, `"Invalid Date"` when invalid (`Date`
     * and Day.js throw a `RangeError`). For the time zone too, RFC 9557's
     * `"2024-05-15T12:00:00+02:00[Europe/Paris]"`, use `toTemporal().toString()`: `yuga()` parses
     * it back to the same instance.
     */
    toISOString(keepOffset?: boolean): string;

    /**
     * Formats to a string in the instance's time zone (`"Wed May 15 2024 06:00:00 GMT-0400 (Eastern
     * Daylight Time)"`), "Invalid Date" when invalid.
     *
     * NOTE: Equivalent to `yuga().toDate().toString()` in the system's time zone. Day.js returns
     * the UTC string instead, see `toUTCString`. The day and month names are `yuga.en`'s, so
     * changing them changes this string too.
     */
    toString(): string;

    /**
     * Formats to a UTC string (`"Wed, 15 May 2024 10:00:00 GMT"`), "Invalid Date" when invalid.
     *
     * NOTE: Equivalent to `yuga().toDate().toUTCString()` and Day.js's `toString()`. The day and
     * month names are `yuga.en`'s, so changing them changes this string too (and it's no longer an
     * RFC 7231 date that `Date.parse` reads back).
     */
    toUTCString(): string;

    /**
     * Get the number of milliseconds since the Unix Epoch of the Yuga class.
     *
     * NOTE: Equivalent to `yuga().toDate().valueOf()`, `NaN` when invalid.
     */
    valueOf(): number;
  }

  /**
   * The type of an instance. `Yuga<Ids>` is the instance of a factory with the addons `Ids` (their
   * ids, see `AddonKinds`): core's members plus what each addon adds to an instance, and what
   * returns an instance returns the same type. `Yuga` is plain core.
   *
   * NOTE: An alias of `YugaMembers` (core's members) and the kinds, since an interface can't extend
   * what depends on the type parameter.
   */
  export type Yuga<Ids extends string = never> = YugaMembers<Ids> & Kinds<Ids, "Yuga">;

  export namespace Yuga {
    /**
     * A valid instance (`isValid()` narrows to it): the methods that are `null` only when invalid
     * aren't.
     */
    export type Valid<Ids extends string = never> = {
      toTemporal(): Temporal.ZonedDateTime;
      toInstant(): Temporal.Instant;
      toPlainDate(): Temporal.PlainDate;
      toJSON(): string;
      // NOTE: The overrides first: they are the overloads a call tries first.
    } & Yuga<Ids>;
  }

  /**
   * The class of every instance, what an addon patches (`yugaClass.prototype`) and creates
   * instances with (`yugaClass.create`). Addons are given it, they don't have to import it.
   */
  export interface YugaClass<Ids extends string = never> {
    readonly [idsOf]?: IdsOf<Ids>;

    new (config: yuga.Config): yuga.Yuga<Ids>;

    readonly prototype: yuga.Yuga<Ids>;

    /**
     * The factory of the class (`yuga.with`), so code that has an instance (`instance.constructor`)
     * can reach the factory it belongs to.
     */
    readonly f: yuga.Factory<Ids>;

    /**
     * Creates an instance straight from epoch milliseconds (`NaN` for invalid) in a time zone
     * (`undefined` for the system's), skipping parsing. This is how every method that returns a new
     * instance creates it.
     *
     * @param localeName - The name of a registered locale, the global locale by default.
     * @param chronology - The calendar (Temporal's id, see `yugajs/addons/chronology`), the global
     *   chronology by default.
     * @param temporal - The zoned date time of the same epoch and time zone if one was already
     *   built, it becomes the instance's `$T`.
     */
    create(
      epoch: number,
      zone: string | undefined,
      localeName?: string,
      chronology?: string,
      temporal?: Temporal.ZonedDateTime | null
    ): yuga.Yuga<Ids>;
  }

  export interface Config {
    parsable?: Parsable;
    /**
     * The format of a string parsable (`"DD/MM/YYYY HH:mm"`), or a list of formats where the first
     * that parses wins. Needs `yugajs/addons/custom-parse-format`, strings with a format are
     * invalid without it (see `yuga.$.parseFormatted`).
     */
    format?: string | readonly string[];
    /**
     * Strict format parsing, a string that doesn't format back to itself is invalid (see `format`).
     */
    strict?: boolean;
    /**
     * Use the `"UTC"` time zone instead of the system's, parsables that have a time zone of their
     * own (Yuga instances, `Temporal.ZonedDateTime`) keep it.
     */
    utc?: boolean;
    /**
     * The time zone of the instance (an IANA name, or an offset such as `"+05:30"`), it takes
     * precedence over `utc` and the time zone of the parsable. Wall-clock values are read in it. An
     * unknown time zone is an invalid instance (in the default time zone).
     */
    zone?: string;
    /**
     * The locale of the instance, a name or an object to register (see `yuga.locale`). The global
     * locale by default, or the locale of a parsed instance. A calendar in the name
     * (`"he-u-ca-hebrew"`) is the chronology of `yugajs/addons/chronology`, ignored without it.
     */
    locale?: string | Locale;
  }

  /**
   * The options of `yuga(parsable, options)` of a factory with the addons `Ids`: the fields of
   * `Config` but the parsable, plus the ones each addon adds (their `Options` kind).
   */
  export type Options<Ids extends string = never> = Omit<Config, "parsable" | "chronology"> &
    Kinds<Ids, "Options">;

  /**
   * The options of `diff`, a boolean is the same as `{ float }` (Day.js's third argument).
   */
  export interface DiffOptions {
    /**
     * Keep the fraction instead of truncating toward zero.
     */
    float?: boolean;
    /**
     * Use Temporal's calendar arithmetic (`ZonedDateTime#until` totaled in the unit) instead of
     * Day.js's algorithm: Jan 31 to Feb 29 is exactly 1 month.
     */
    exact?: boolean;
  }

  export interface FactoryMembers<Ids extends string = never> {
    readonly [idsOf]?: IdsOf<Ids>;

    /**
     * The helpers addons are made of, see `Utils`.
     */
    $: Utils<Ids>;

    /**
     * Create an instance, now by default (see `Parsable`). Strings without a format are ISO 8601
     * and Day.js's loose `YYYY-MM-DD HH:mm:ss.SSS` in the system's time zone.
     *
     * @example
     *   yuga("2024-05-15 10:20");
     */
    (parsable?: Parsable<Ids>): Yuga<Ids>;
    /**
     * Create an instance from a string in a format (Day.js's `customParseFormat`), and optionally
     * in a locale (for the names of months and weekdays, and the instance's locale).
     *
     * Needs `yugajs/addons/custom-parse-format` (`yuga.with(customParseFormat)`), strings with a
     * format are invalid without it.
     *
     * Tokens: `Y YYYY YY M MM MMM MMMM D DD Do d dd ddd dddd w ww H HH h hh m mm s ss S SS SSS A a
     * Q Z ZZ X x`, text in brackets is literal. Missing fields default the same as Day.js (the
     * current year, the 1st of the month, midnight), strings that don't match are invalid, and so
     * are unknown weekday and month names.
     *
     * A list of formats tries each in order and keeps the first valid result. Strict parsing
     * (`true` as the last argument) makes strings that don't format back to themselves invalid:
     * overflowing values (`"2024-02-30"`) and weekdays that don't match the date.
     *
     * @example
     *   yuga("15/05/2024", "DD/MM/YYYY");
     *
     * @example
     *   yuga("15 mai 2024", "D MMMM YYYY", "fr");
     *
     * @example
     *   yuga("2024-02-30", "YYYY-MM-DD", true).isValid(); // false
     *
     * @example
     *   yuga("2024-05-15", ["DD/MM/YYYY", "YYYY-MM-DD"]);
     */
    (
      parsable: Parsable<Ids>,
      format: string | readonly string[],
      locale?: string | Locale<Ids>,
      strict?: boolean
    ): Yuga<Ids>;
    (parsable: Parsable<Ids>, format: string | readonly string[], strict: boolean): Yuga<Ids>;
    /**
     * Create an instance with options, Day.js's `dayjs(date, { utc, locale })`.
     *
     * @example
     *   yuga("2024-05-15 10:20", { utc: true });
     *
     * @example
     *   yuga("2024-05-15", { locale: "es" });
     */
    (parsable: Parsable<Ids>, options: Options<Ids>): Yuga<Ids>;

    /**
     * Check if a value is an `Yuga` class.
     */
    isYuga(that: unknown): that is Yuga;

    /**
     * Create a Yuga object from a Unix timestamp, 10 digits, seconds since the Unix Epoch.
     */
    unix(value: number | bigint): Yuga<Ids>;

    /**
     * Create an instance in a time zone (Day.js's `dayjs.tz`): wall-clock values (strings without
     * an offset, plain Temporal values) are read in it, moments (numbers, dates, instants, strings
     * with an offset) keep their moment.
     *
     * @example
     *   yuga.tz("2024-05-15 10:20", "Asia/Tokyo").toISOString(); // "2024-05-15T01:20:00.000Z"
     *
     *   NOTE: An unknown time zone is an invalid instance (Day.js throws a `RangeError`), the same
     *   as the `zone` option.
     */
    tz: {
      (parsable: Parsable<Ids>, zone?: string): Yuga<Ids>;
      /**
       * A string in a format, read in the time zone. Needs `yugajs/addons/custom-parse-format`.
       */
      (parsable: Parsable<Ids>, format: string, zone: string): Yuga<Ids>;
      /**
       * The system's time zone id (`"America/New_York"`). It is read once, and the fields of
       * instances in the system's time zone come from it. Changing `TZ` at runtime isn't supported
       * (Day.js and Luxon follow it): what still reads the live zone (`toString()`, parsing a
       * non-ISO local string with `Date`) can then mix the old zone and the new one. Set `TZ`
       * before the process starts, or use `.tz(zone)` for a time zone that changes.
       *
       * NOTE: When `Temporal` can't read the system's time zone (or reads it differently from
       * `Date`), core follows `Date` in every epoch, but this (and `tz()`) gives the fixed offset
       * (`"-05:00"`) `Date` has now, and a `Temporal` value is built with the fixed offset `Date`
       * has at its instant. So `endOf("hour" | "minute" | "second")` in the repeated hour of a fall
       * back ends one unit late (`startOf` is right), precise-diff and the recurrence, shift and
       * interval addons are exact only when both instants share an offset, the interval addon's
       * `formatRange` and `tz()` use the offset `Date` has now, and two offset changes within two
       * days that cancel out are missed.
       */
      guess(): string;
      /**
       * The time zone of new instances that don't set one (`undefined` resets to the system's). A
       * zone is kept even when it is the system's, it doesn't follow runtime changes to `TZ`. An
       * unknown time zone is ignored, the default stays as it was.
       */
      setDefault(zone?: string): void;
    };

    /**
     * Create an instance, the same as `yuga(parsable, format, locale, strict)` with `utc: true`
     * (Day.js's `dayjs.utc`): in the `"UTC"` time zone, except a parsable that has a time zone of
     * its own (a Yuga instance, `Temporal.ZonedDateTime`), which keeps it. A format, or a list of
     * formats, needs `yugajs/addons/custom-parse-format`.
     */
    utc(
      parsable?: Parsable<Ids>,
      format?: string | readonly string[],
      locale?: string | Locale<Ids> | boolean,
      strict?: boolean
    ): Yuga<Ids>;

    /**
     * Get the global locale's name (`"en"`).
     */
    locale(): string;
    /**
     * Set the global locale (the one new instances use) and return its name. Names are any BCP 47
     * tag (built out of `Intl`, lowercased: `"en-GB"` is `"en-gb"`) or registered locales, a name
     * with an object registers the object (overriding `Intl`), and a locale object registers it
     * under its own name. Unknown locales keep the global one. A calendar in the name
     * (`"he-u-ca-hebrew"` is `"he"`) is the chronology of `yugajs/addons/chronology`, ignored
     * without it.
     *
     * NOTE: At most 512 tags are built out of `Intl` (every valid tag is a locale, `en-x-u123`
     * too), another tag is unknown after that. Locales registered with an object aren't limited.
     */
    locale<W extends number = Weekday, Y extends number = 1 | 2 | 3 | 4 | 5 | 6 | 7>(
      preset: string | LocaleInput<W, Y, Ids>,
      object?: LocaleInput<W, Y, Ids>
    ): string;
    /**
     * Resolve (and register) a locale without setting the global one, its name or `null` when
     * unknown (an invalid or unsupported tag, or one past the 512 built out of `Intl`).
     */
    locale<W extends number = Weekday, Y extends number = 1 | 2 | 3 | 4 | 5 | 6 | 7>(
      preset: string | LocaleInput<W, Y, Ids>,
      object: LocaleInput<W, Y, Ids> | undefined,
      isLocal: true
    ): string | null;

    /**
     * Every registered locale, keyed by name (built-in `en`, and every locale resolved so far).
     */
    locales: Record<string, Locale<Ids>>;

    /**
     * Day.js's name of `locales`.
     */
    Ls: Record<string, Locale<Ids>>;

    /**
     * The built-in English locale (Day.js's `en`).
     */
    en: Locale<Ids>;

    /**
     * A new factory with addons installed, the factory it's called on is left as it is, and calls
     * chain: `yuga.with(a, b).with(c)`. The new factory has its own class, hooks, settings and
     * format tokens. Each is a copy of its parent's: its settings (the current locale, the default
     * time zone) are copied when it's made, then independent. Time zone data and the registered
     * locales are shared by every factory.
     *
     * - `with(addon, config)` gives the addon a config (a list of addons has the default ones).
     *   Installing an addon again with the same config object (`===`) returns the factory itself, a
     *   different one replaces the config in the new factory only. That includes no config:
     *   `f.with(a)` on a factory that has `a` with a config gives a child with the default config.
     * - The addons an addon depends on (`dependencies`) are installed first, with their default
     *   config. One that's installed already is never installed again, its config stays.
     * - An instance of any factory works in the others (`isSame`, `diff`, `isYuga`), the instances a
     *   factory returns are its own, and `yuga(instance)` moves an instance into a factory.
     *
     * @example
     *   const yuga = base.with(relativeTime, { rounding: Math.floor });
     */
    with<T = never, Added extends string = never>(
      addon: Addon<T, Added>,
      ...args: yuga.ConfigArgs<T>
    ): Factory<Ids | Added>;
    with<Added extends string = never>(...addons: Addon<undefined, Added>[]): Factory<Ids | Added>;

    /**
     * An escape hatch that changes yuga for every factory, not the way to add features (that is
     * `with`). Each function is called with core's class and the root factory, so every factory
     * sees what it changes, the ones made before too (their classes extend core's), whichever
     * factory `augment` is called on. For a local fix before a patched release, or to reshape the
     * whole library.
     *
     * - A last argument that isn't a function is the options, see `AugmentOptions`.
     * - Addons can't be passed (a type error, and at runtime they're skipped): install them with
     *   `with`.
     * - A function that throws is caught and reported with a `console.warn` in development, the rest
     *   still run.
     * - In development (`process.env.NODE_ENV` isn't `"production"`) the first call that doesn't turn
     *   it off logs one warning.
     * - New methods need types: declare them on `yuga.YugaMembers` (instance methods) or
     *   `yuga.FactoryMembers` (members of the factory) with `declare module "yugajs"`. Replacing an
     *   existing method needs none.
     *
     * @example
     *   yuga.augment(
     *     (Class) => {
     *       Class.prototype.isWeekend = function () {
     *         return this.day() % 6 === 0;
     *       };
     *     },
     *     { warn: false }
     *   );
     */
    augment(
      ...args: [Augmenter, ...Augmenter[]] | [Augmenter, ...Augmenter[], AugmentOptions]
    ): void;
  }

  /**
   * A function of `yuga.augment`: it gets core's class and the root factory. A type error for an
   * addon (the brand of `Addon` is `never` here).
   */
  export type Augmenter = ((yugaClass: YugaClass, yugaFactory: Factory) => void) & {
    readonly $addon?: never;
  };

  /**
   * The options of `yuga.augment`.
   */
  export interface AugmentOptions {
    /**
     * `false` turns off the warning the first call logs in development.
     */
    warn?: boolean;
  }

  /**
   * The type of a factory. `Factory<Ids>` is the factory with the addons `Ids` installed (the
   * result of `base.with(a, b)`): core's members plus what each addon adds to a factory, and the
   * instances, rules and durations it makes are of the same type. `Factory` is plain core.
   *
   * NOTE: An alias of `FactoryMembers` (core's members) and the kinds, since an interface can't
   * extend what depends on the type parameter.
   */
  export type Factory<Ids extends string = never> = FactoryMembers<Ids> & Kinds<Ids, "Factory">;

  /**
   * The config argument of `yuga.with` for an addon with a config of `T`: none for `undefined`
   * (`Addon<undefined>` takes no config), optional when `T` includes `undefined` (`Addon<Config |
   * undefined>`), required otherwise.
   *
   * NOTE: "No config" is `undefined`, not `void`: `undefined extends void`, so a config of `void`
   * would be optional rather than refused.
   */
  export type ConfigArgs<T> = [T] extends [never]
    ? []
    : [T] extends [undefined]
      ? []
      : undefined extends T
        ? [config?: T]
        : [config: T];

  /**
   * Every value `yuga()` can parse, see `yuga.$.parse` for how each is read.
   */
  export interface ExpandableParsable<Ids extends string = never> {
    /**
     * Returns yuga representation of `now` equivalent to `yuga(new Date())`.
     */
    undefined: undefined;
    /**
     * Returns yuga representation of an `Invalid Date` equivalent to `yuga(new Date(NaN))`.
     *
     * NOTE: `null` is invalid, the same as Day.js and Moment.js (`dayjs(null).isValid()` is
     * `false`), unlike `undefined`, which is now.
     */
    null: null;
    /**
     * Can be used to parse custom strings.
     */
    dateString: string;
    timestamp: number;
    dateClass: Date;
    itself: Yuga | Yuga<Ids>;
    zonedDateTime: Temporal.ZonedDateTime;
    instant: Temporal.Instant;
  }

  export type Parsable<Ids extends string = never> =
    | ExpandableParsable<Ids>[keyof ExpandableParsable<Ids>]
    | Inputs<Ids>;

  /**
   * Units are case-insensitive (`"Year"`, `"MONTHS"`), except the short `D` (date) and `M` (month).
   * `"isoWeek"` is a week everywhere (`add`, `diff`…), whose bounds start on Monday (`startOf`).
   *
   * One rule for an unknown unit (`"bogus"`), in core and every addon: a method that returns an
   * instance returns an invalid one, a number is `NaN`, a comparison is `false` and a list is
   * empty. A missing unit is the method's default (milliseconds for most).
   */
  export type Unit = Unit.Short | Unit.Long | Unit.Plural | Unit.Loose | "isoWeek" | "isoWeeks";

  export namespace Unit {
    export interface Map {
      ms: "millisecond";
      s: "second";
      m: "minute";
      h: "hour";
      d: "day";
      D: "date";
      w: "week";
      M: "month";
      q: "quarter";
      y: "year";
    }

    export type Short = keyof Map;

    export type Long = Map[keyof Map];

    export type Plural = `${Long}s`;

    export type Loose = Capitalize<Long | Plural> | Uppercase<Long | Plural> | "Q";
  }

  /**
   * The registry of what each addon adds to the types of a factory that has it, keyed by the
   * addon's id (`defineAddon<undefined, "recurrence">`). An addon declares its entry, a type-level
   * function of the ids the factory has:
   *
   * ```ts
   * declare module "yugajs" {
   *   namespace yuga {
   *     interface AddonKinds<Ids extends string> {
   *       recurrence: {
   *         Factory: { recurrence: RecurrenceFactory<Ids> };
   *         Recurrence: { humanize(): string };
   *       };
   *     }
   *   }
   * }
   * ```
   *
   * Declaring the entry adds no member to any type: a factory merges the entries of its own ids
   * only. An entry says which value it extends by the kind: `Yuga`, `Factory`, `Recurrence`,
   * `Duration`, `Interval`, `Value` (what a rule reads its `duration` as), `Options` (the options
   * of `yuga(parsable, options)`), `Locale` (fields of a locale object) and `Utils` (members merged
   * into the type, which may use `Ids` to name the factory's own types), and `Input` (a union
   * member of what `yuga()` parses). A member that needs another addon is gated on its id:
   * `"recurrence" extends Ids ? { ... } : {}`.
   */
  // oxlint-disable-next-line typescript/no-empty-object-type
  export interface AddonKinds<Ids extends string> {}

  type UnionToIntersection<U> = (U extends unknown ? (value: U) => void : never) extends (
    value: infer I
  ) => void
    ? I
    : never;

  /**
   * The members of one kind of value (`"Yuga"`, `"Factory"`, `"Recurrence"`) that the addons `Ids`
   * add, merged (an empty object for the addons that add none).
   */
  export type Kinds<Ids extends string, Kind extends string> = UnionToIntersection<
    {
      [I in Ids]: I extends keyof AddonKinds<Ids>
        ? AddonKinds<Ids>[I] extends Record<Kind, infer Members>
          ? Members
          : // NOTE: `{}`, not `unknown`: a union with `unknown` is `unknown`, and the addons that
            // add something would be lost.
            // oxlint-disable-next-line typescript/no-empty-object-type
            {}
        : // oxlint-disable-next-line typescript/no-empty-object-type
          {};
    }[Ids]
  >;

  /**
   * The extra values `yuga()` parses with the addons `Ids` (their `Input` kind), `never` for none.
   */
  export type Inputs<Ids extends string> = {
    [I in Ids]: I extends keyof AddonKinds<Ids>
      ? AddonKinds<Ids>[I] extends Record<"Input", infer Input>
        ? Input
        : never
      : never;
  }[Ids];
}

/**
 * Makes an addon (installed with `yuga.with`). It returns the addon as it is, the call types its
 * arguments and lists the addons it needs (the brand of the `Addon` type exists in types only).
 */
export const defineAddon = <TConfig, Ids extends string = never>(
  addon: (config: TConfig, Class: yuga.YugaClass<Ids>, factory: yuga.Factory<Ids>) => void,
  dependencies?: readonly Addon<never, Ids>[]
): Addon<TConfig, Ids> => {
  addons.add(addon);

  return <Addon<TConfig, Ids>>(
    (<unknown>(dependencies ? Object.assign(addon, { dependencies }) : addon))
  );
};

export type Addon<TConfig, Ids extends string = never> = yuga.Addon<TConfig, Ids>;

export { yuga };
