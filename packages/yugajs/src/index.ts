import {
  classOf,
  daysInMonth,
  fieldsAt,
  Cache,
  zonedDateTimeOf,
  fieldsOf,
  isDate,
  timeOf,
  isYuga,
  isUndefined,
  shortUnit,
  systemZoneId,
  timeClip,
  zoneOf,
  toNumber,
  wallEpoch,
  wallOf,
  zoneIdOf,
  lengths,
  type Writable,
} from "./internal.js";
import { valueOfAdd } from "./manipulate.js";
import { coreMethods, onFactory } from "./methods.js";
import { isoYear, nanoDigits, offsetString, pad } from "./text.js";
import { createUtils, defaultZone, reasonOf, type Settings } from "./utils.js";

/**
 * The offset of an instance in seconds east of UTC, cached along with its fields.
 */
const secondsOf = (instance: yuga.Yuga): number => fieldsOf(instance)[8]!;

/**
 * The days since the Unix Epoch of the last `toISOString`, and its `YYYY-MM-DD`.
 */
let isoDay = NaN;
let isoDate = "";

/**
 * The minutes of the last offset `toISOString(true)` or `toString` wrote, and its `+02:00`.
 */
let isoOffsetMinutes = NaN;
let isoOffset = "";

/**
 * The `+02:00` of an offset in whole minutes.
 */
const offsetText = (minutes: number): string => {
  // NOTE: perf, the offset of the last call is cached, the same as the day.
  if (minutes !== isoOffsetMinutes) {
    isoOffsetMinutes = minutes;
    isoOffset = offsetString(minutes, ":");
  }

  return isoOffset;
};

/**
 * The minutes since the Unix Epoch of the last `toISOString`, and its `YYYY-MM-DDTHH:mm:`.
 */
let isoMinute = NaN;
let isoHead = "";

/**
 * The ISO string of an epoch, "Invalid Date" for `NaN`: UTC, or with the offset text given.
 */
const utcString = (epoch: number, offset = "Z"): string => {
  const minute = Math.floor(epoch / 6e4);

  // NOTE: perf, `Date#toISOString` is slow in V8. The date of the last day and the head of the last
  // minute are cached, the rest is plain arithmetic. Invalid instances are "Invalid Date" (`Date`
  // and Day.js throw a `RangeError`).
  if (minute !== isoMinute) {
    const day = Math.floor(epoch / 864e5);

    if (day !== isoDay) {
      const [year, month, date] = fieldsAt(epoch, "UTC");

      if (year! !== year!) return "Invalid Date";

      isoDay = day;
      isoDate = `${isoYear(year)}-${pad(month! + 1)}-${pad(date!)}`;
    }

    // NOTE: Below a day in milliseconds, a 32-bit integer: the divisions of integers are cheaper.
    const time = (epoch - day * 864e5) | 0;

    isoMinute = minute;
    isoHead = `${isoDate}T${pad((time / 36e5) | 0)}:${pad(((time / 6e4) | 0) % 60)}:`;
  }

  const t = (epoch - minute * 6e4) | 0;

  return `${isoHead}${pad((t / 1e3) | 0)}.${pad(t % 1e3, 3)}${offset}`;
};

/**
 * An instance's nanoseconds past the milliseconds as they are printed, before the offset.
 */
const finer = (instance: yuga.Yuga, offset: string): string =>
  instance.$n ? nanoDigits(instance.$n) + offset : offset;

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
    instance.$k,
    instance.$n
  );

/**
 * A new instance at an epoch, in the time zone, locale and chronology of another.
 */
const derive = (instance: yuga.Yuga, epoch: number, nanoseconds?: number): yuga.Yuga =>
  classOf(instance).create(epoch, instance.$z, instance.$l, instance.$k, nanoseconds);

/**
 * A valid instance moved by microseconds, nanoseconds or an amount with a fraction of a
 * millisecond, invalid for any other unit: what `valueOfAdd` doesn't move (it gives `NaN`).
 *
 * NOTE: perf, out of `add` and `subtract` so whole milliseconds pay nothing for these.
 */
const addFiner = (
  instance: yuga.Yuga,
  value: number,
  uglyUnit: yuga.Unit | undefined
): yuga.Yuga => {
  const unit = uglyUnit == null ? "ms" : shortUnit(uglyUnit);
  // NOTE: How many of the unit a millisecond has, the other units are milliseconds first.
  const size = unit === "us" ? 1e3 : unit === "ns" ? 1e6 : 1;
  if (size === 1) {
    const length = lengths[unit!]!;
    // NOTE: Days and longer are calendar units.
    const ms = length < 864e5 ? value * length : NaN;
    const whole = Math.round(ms);

    // NOTE: `msOf`, a rounding error away from a whole millisecond is that millisecond.
    value = Math.abs(ms / whole - 1) > Number.EPSILON ? ms : whole;
  }

  // NOTE: The remainder is exact for any number, a fraction of the unit goes to the nearest
  // nanosecond.
  const rest = value % size;
  // NOTE: Half a nanosecond goes away from zero, `Math.round` takes it up.
  const fine = rest * (1e6 / size);
  const nanoseconds = Math.trunc((fine % 1) + fine) + instance.$n;
  const carry = Math.floor(nanoseconds / 1e6);
  const moved = timeClip(instance.$e + (value - rest) / size + carry);

  return derive(instance, moved, nanoseconds - carry * 1e6);
};

/**
 * The config of a call with options: the options and the parsable, `undefined` for a list (the
 * template).
 */
const configOf = (
  options: yuga.Options | readonly string[] | null,
  parsable?: yuga.Parsable
): yuga.Config | undefined => {
  if (Array.isArray(options)) return;

  // NOTE: `for...in` and not a spread, so options inherited from a prototype are read too, as
  // Day.js reads them.
  type Fields = Record<string, yuga.Config[keyof yuga.Config]>;
  const config: Fields = {};

  for (const key in options) config[key] = (<Fields>options)[key];

  config["parsable"] = parsable;

  return config;
};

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
): yuga.Yuga => {
  return <yuga.Yuga>(classOf(instance)
    .$.handlers.get(<{ readonly prototype: object }>value?.constructor)
    // NOTE: A handler is typed with the instances of its constructor, which `value` is (see
    // `yuga.$.handlers`).
    ?.add?.(instance, <object>value, sign) ?? instance.add(<0>(toNumber(value) * sign), unit));
};

// NOTE: perf, apart from `initialize`, and too large for V8 to inline (more than 460 bytes of
// bytecode, the nanoseconds are read here for that too). Inlined, the constructor was too large to be
// inlined itself once a config had been read, and every instance took up to 40% longer to create.
// `node --trace-turbo-inlining` says "exceeds bytecode limit" for it.
const initializeFrom = (instance: Writable, config: yuga.Config): void => {
  const { $, s } = classOf(instance);

  const zone = $.zone(config);
  const { parsable } = config;

  // NOTE: The fields are assigned in the same order everywhere, instances share a single shape. An
  // unknown time zone (`""`, see `zoneIdOf`) is an invalid instance in the default one.
  // NOTE: `choose` reads the options of `yugajs/addons/disambiguation`, `undefined` without
  // them. A hook of its own: wrapping `parse` would cost numbers, dates and now their fast path.
  instance.$e = zone === "" ? NaN : ($.choose?.(config, zone) ?? $.parse(config, zone));
  // NOTE: The nanoseconds past the milliseconds (0 to 999,999): an instance's, a
  // `Temporal.ZonedDateTime`'s or `Instant`'s, or the digits 4 to 9 of the fraction of the time of a
  // date and time string. None for anything else, a string read by a format, or an invalid date.
  let nanoseconds = 0;

  if (!(instance.$e < 8.64e15)) {
    // NOTE: None, see `create`. An invalid instance's says why (see `Yuga#reason`).
    if (instance.$e !== instance.$e) nanoseconds = reasonOf(config, zone);
  } else if (typeof parsable === "string") {
    // NOTE: Only the time after the date the string starts with (extended or basic), which the parser
    // reads: not one in a comment (RFC 2822), nor in text read by `Date`.
    // They're read from what `parse` read, the string after `preparse`.
    const read = $.preparse?.(parsable, config) ?? parsable;
    // NOTE: perf, no regex for most. A `YYYY-MM-DDTHH:mm:ss` string (`-` at 7, `:` at 16) with 4
    // digits of a fraction has a digit at 23 (`toISOString`'s `Z` is there), the shortest of the
    // others (`2024T10:20:30.1234`) is 18 characters.
    const fraction =
      read.length > 17 &&
      (read.charCodeAt(7) !== 45 ||
        read.charCodeAt(16) !== 58 ||
        (read.charCodeAt(23) ^ 48) < 10) &&
      !config.format &&
      /^(?:[+-]\d\d)?\d{4}[-/\dw]*[t\s]+\d\d:?\d\d:?\d\d[.,]\d{3}(\d{1,6})/i.exec(read);

    // NOTE: A format's reader (`yugajs/addons/custom-parse-format`) leaves them on the config.
    if (fraction) nanoseconds = +fraction[1]!.padEnd(6, "0");
    else if (config.format) nanoseconds = (<{ $n?: number }>config).$n || 0;
  } else if (typeof parsable !== "object" || parsable === null) {
    // NOTE: perf, a number (`yuga.utc(epoch)`) stops here.
  } else if (isYuga(parsable)) {
    // NOTE: An instance of an older copy of the library has none.
    nanoseconds = parsable.$n || 0;
  } else if (parsable instanceof Temporal.ZonedDateTime || parsable instanceof Temporal.Instant) {
    // NOTE: `epochMilliseconds` is floored, the rest is positive before 1970 too.
    const rest = Number(parsable.epochNanoseconds % 1_000_000n);

    nanoseconds = rest < 0 ? rest + 1e6 : rest;
  } else {
    // NOTE: A reader of another object (`yugajs/addons/inputs`) leaves them there too.
    nanoseconds = (<{ $n?: number }>config).$n || 0;
  }

  instance.$n = nanoseconds;
  instance.$z = zone === "" ? s.z : zone;

  // NOTE: The locale of the config, with `yugajs/addons/locales` (without it every instance is `en`),
  // else a date's own, unless the factory's was chosen.
  instance.$l =
    (config.locale && $.localeName?.(config.locale)) ||
    (!$.hasOwnLocale && isYuga(parsable) && parsable.$l) ||
    s.l;
  // NOTE: The factory's chronology, ISO without `yugajs/addons/chronology`, whose `fields` hook
  // reads the config's (see `yuga.$.calendar`).
  instance.$k = $.calendar.id;
  instance.$h = new Cache();
  instance.$c = $.calendar.fields?.(instance, config);
};

// NOTE: perf, the constructor's work is out of the class so the class of a factory made by `with`
// can be a plain function that calls it: `new` of a derived class was 35% slower in every method
// that creates an instance (`create` is `new Class`), a function is as fast as core's class.
const initialize = (
  instance: Writable,
  config: yuga.Config | number,
  zone?: string,
  localeName?: string,
  chronology?: string,
  nanoseconds?: number
): void => {
  const { $, s } = classOf(instance);

  if (typeof config === "number") {
    let epoch = config;
    let past = 0;

    // NOTE: Anything but an integer from 0 to 999,999 is an invalid instance (`create` takes them
    // from outside), and so is any but 0 at the last millisecond of the range, there is no time past
    // it. perf, most are created without them, two comparisons then.
    if (nanoseconds !== undefined && nanoseconds !== 0) {
      // NOTE: Kept on an invalid one too, a negative one says why it is (see `Yuga#reason`).
      past = nanoseconds;

      if (!(nanoseconds >>> 0 === nanoseconds && nanoseconds < (config < 8.64e15 ? 1e6 : 1))) {
        epoch = NaN;
      }
    }

    instance.$e = epoch;
    instance.$n = past;
    instance.$z = zone;
    instance.$l = localeName ?? s.l;
    instance.$k = chronology ?? $.calendar.id;
    instance.$h = new Cache();
    instance.$c = $.calendar.fields?.(instance);

    return;
  }

  initializeFrom(instance, config);
};

// NOTE: Addons add methods to `yuga.Yuga` (see `yuga.with`), which the class itself doesn't
// have, so the class merges with the interface instead of implementing it. Each member of the
// class is left out of the types (`stripInternal`): its signature would hide the interface's. That
// tag can't be written here, a comment with it strips the declaration below it.
// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
export interface Yuga extends yuga.Yuga {}
// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
export class Yuga {
  /**
   * @internal
   */
  declare or: yuga.ValueClass<yuga.Yuga, yuga.Yuga.Reason>["or"];

  /**
   * @internal
   */
  declare readonly $isYugaClass: true;

  // NOTE: The state of a factory, set by `make` on its class (every factory has its own class, see
  // `yuga.with`): the hooks, the settings, the factory and the addons installed.
  /**
   * @internal
   */
  declare static $: yuga.Utils;
  /**
   * @internal
   */
  declare static s: Settings;
  // NOTE: Public: `instance.constructor.f` is the way back to the factory (see `yuga.YugaClass`).
  declare static f: yuga.Factory;
  /**
   * @internal
   */
  declare static a: readonly Install[];

  /**
   * @internal
   */
  get $v(): boolean {
    // NOTE: `NaN` is the only value not equal to itself.
    return this.$e === this.$e;
  }

  /**
   * Milliseconds since the Unix Epoch, `NaN` when invalid. Along with `$z` it is the whole state of
   * the instance, the unit fields below are derived from both (see `fieldsOf`).
   *
   * @internal
   */
  declare readonly $e: number;

  /**
   * The nanoseconds past `$e`, an integer from 0 to 999,999 (0 when invalid). `$e` is floored, so
   * they are positive before 1970 too.
   *
   * @internal
   */
  declare readonly $n: number;

  /**
   * The IANA time zone of the instance, `undefined` is the system's (which `Date` follows).
   *
   * @internal
   */
  declare readonly $z: string | undefined;

  /**
   * The name of the instance's locale (`"en"`), the factory's locale when it was created. Its
   * language only, the calendar is the chronology.
   *
   * @internal
   */
  declare readonly $l: string;

  /**
   * The calendar of the instance, its chronology (`"iso8601"`, the factory's when it was created).
   * Core only keeps it and passes it on, `yugajs/addons/chronology` reads and sets it (see
   * `yuga.$.calendar`).
   *
   * @internal
   */
  declare readonly $k: string;

  /**
   * The zoned date time of the instance, `null` when invalid.
   *
   * NOTE: Built on access (the last one is kept, see `zonedDateTimeOf`), the hot paths (parsing,
   * getters, comparisons and most setters in the system's time zone or UTC) don't need it.
   *
   * @internal
   */
  get $T(): Temporal.ZonedDateTime | null {
    return zonedDateTimeOf(this);
  }

  // NOTE: The fields are computed together (`fieldsOf`) on the first read of any of them, most
  // instances are created and compared or formatted without reading every one.
  //
  // NOTE: perf, every getter is its own function literal. Closures of one literal (created in a
  // loop) share their type feedback and optimized code, reading one field slowed the others (3x on
  // `quarter`).
  /**
   * @internal
   */
  get year(): number {
    return fieldsOf(this)[0]!;
  }

  /**
   * @internal
   */
  get month(): number {
    return fieldsOf(this)[1]! + 1;
  }

  /**
   * @internal
   */
  get day(): number {
    return fieldsOf(this)[2]!;
  }

  /**
   * @internal
   */
  get dayOfWeek(): number {
    // NOTE: Sunday is 0 in the fields. `NaN` isn't 0.
    const day = fieldsOf(this)[7]!;

    return day === 0 ? 7 : day;
  }

  /**
   * @internal
   */
  get hour(): number {
    return fieldsOf(this)[3]!;
  }

  /**
   * @internal
   */
  get minute(): number {
    return fieldsOf(this)[4]!;
  }

  /**
   * @internal
   */
  get second(): number {
    return fieldsOf(this)[5]!;
  }

  /**
   * @internal
   */
  get millisecond(): number {
    return fieldsOf(this)[6]!;
  }

  /**
   * @internal
   */
  get microsecond(): number {
    return this.$v ? ~~(this.$n / 1e3) : NaN;
  }

  /**
   * @internal
   */
  get nanosecond(): number {
    return this.$v ? this.$n % 1e3 : NaN;
  }

  /**
   * @internal
   */
  get quarter(): number {
    // NOTE: perf, no `%`: once it has seen the `NaN` of an invalid instance, V8 computes it on
    // doubles, a call into C (~2 ns). A division and a floor stay a couple of instructions. A year
    // of another calendar can have more than 12 months, the 10th and later are the fourth quarter.
    return Math.min(4, Math.floor(fieldsOf(this)[1]! / 3) + 1);
  }

  /**
   * @internal
   */
  get daysInMonth(): number {
    const fields = fieldsOf(this);

    // NOTE: `NaN` when invalid.
    return daysInMonth(fields[0]!, fields[1]!);
  }

  /**
   * @internal
   */
  get offset(): string {
    // NOTE: `null` when invalid, which the type of an invalid instance doesn't show (the same
    // for the three below, `toJSON` and `toTemporal`).
    if (!this.$v) return <never>null;

    const seconds = secondsOf(this);
    // NOTE: Local mean time has seconds, written as Temporal writes them.
    const past = seconds % 60;
    const text = offsetString((seconds - past) / 60, ":");

    return past ? `${text}:${pad(Math.abs(past))}` : text;
  }

  /**
   * @internal
   */
  get timeZoneId(): string {
    return this.$v ? zoneOf(this) : <never>null;
  }

  /**
   * @internal
   */
  get calendarId(): string {
    return this.$v ? this.$k : <never>null;
  }

  /**
   * @internal
   */
  equals(that: yuga.Parsable): boolean {
    const zoned = that instanceof Temporal.ZonedDateTime;

    // NOTE: The calendar of a `ZonedDateTime` is compared with `toTemporal`'s (ISO for a custom
    // one). An invalid date has none.
    if (zoned && that.calendarId !== this.toTemporal()?.calendarId) return false;

    // NOTE: Then it is read as ISO's, every factory reads that one.
    const other = <yuga.Yuga>(
      (<object>(isYuga(that) ? that : classOf(this).f(zoned ? that.withCalendar("iso8601") : that)))
    );
    // NOTE: Different ids can name one zone (links), `Temporal` knows which, the same in every
    // engine that has it.
    const zone = (date: yuga.Yuga) => new Temporal.ZonedDateTime(0n, zoneOf(date));

    // NOTE: An invalid date has a `NaN` epoch, which equals nothing.
    return (
      this.$e === other.$e &&
      this.$n === other.$n &&
      (zoned || this.$k === other.$k) &&
      zone(<yuga.Yuga>(<object>this)).equals(zone(other))
    );
  }

  /**
   * @internal
   */
  get localeName(): string {
    return this.$v ? this.$l : <never>null;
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
    nanoseconds?: number
  );
  constructor(
    config: yuga.Config | number,
    zone?: string,
    localeName?: string,
    chronology?: string,
    nanoseconds?: number
  ) {
    initialize(<Writable>(<yuga.Yuga>this), config, zone, localeName, chronology, nanoseconds);
  }

  /**
   * Creates an instance straight from epoch milliseconds (`NaN` for invalid) in a time zone
   * (`undefined` for the system's), skipping parsing. This is how every method that returns a new
   * instance creates it.
   *
   * @param localeName - The name of a registered locale, the factory's locale by default.
   * @param chronology - The calendar (Temporal's id), the factory's chronology by default (ISO
   *   without `yugajs/addons/chronology`).
   */
  declare static create: (
    epoch: number,
    zone: string | undefined,
    localeName?: string,
    chronology?: string,
    nanoseconds?: number
  ) => yuga.Yuga;

  /**
   * @internal
   */
  clone(): yuga.Yuga {
    // NOTE: Copying the caches skips the cascade, instances are immutable so they still match.
    const instance = <Writable>classOf(this).create(this.$e, this.$z, this.$l, this.$k, this.$n);

    instance.$c = (<Writable>(<yuga.Yuga>this)).$c;
    // NOTE: Instances are immutable, a clone has the same caches.
    instance.$h = (<Writable>(<yuga.Yuga>this)).$h;

    return instance;
  }

  /**
   * @internal
   */
  // NOTE: perf, numbers pay one `typeof`, objects go through `shiftBy`.
  add(value: number | bigint, unit?: yuga.Unit): yuga.Yuga {
    // NOTE: perf, an invalid instance is immutable and every result is invalid, the same as `set`.
    if (!this.$v) return this;
    if (typeof value === "object") return shiftBy(this, value, unit, 1);

    const epoch = valueOfAdd(this, value, unit, false);

    return epoch === epoch ? derive(this, epoch, this.$n) : addFiner(this, toNumber(value), unit);
  }

  /**
   * @internal
   */
  subtract(value: number | bigint, unit?: yuga.Unit): yuga.Yuga {
    if (!this.$v) return this;
    if (typeof value === "object") return shiftBy(this, value, unit, -1);

    const epoch = valueOfAdd(this, -toNumber(value), unit, false);

    return epoch === epoch ? derive(this, epoch, this.$n) : addFiner(this, -toNumber(value), unit);
  }

  /**
   * @internal
   */
  isValid(): this is yuga.Yuga {
    return this.$v;
  }

  // NOTE: Not in the class's type: only a `Yuga.Invalid` has `reason` there.
  /**
   * @internal
   */
  get reason(): yuga.Yuga.Reason | null {
    // NOTE: An invalid instance has no time past its milliseconds, its `$n` says why where reading
    // failed: -1 unreadable, -2 an unknown time zone, -3 an unknown calendar. Without one it came out of a valid instance or
    // a number: out of range. Every method passes it on.
    return this.$v
      ? null
      : this.$n === -1
        ? "unreadable"
        : this.$n === -2
          ? "unknown-zone"
          : this.$n === -3
            ? "unknown-calendar"
            : "out-of-range";
  }

  /**
   * @internal
   */
  tz(zone: string, keepLocalTime?: boolean): yuga.Yuga {
    const id = zoneIdOf(zone);

    // NOTE: An unknown time zone is an invalid instance.
    return id ? move(this, id, keepLocalTime) : derive(this, NaN, this.$v ? -2 : this.$n);
  }

  /**
   * @internal
   */
  utc(keepLocalTime?: boolean): yuga.Yuga {
    // NOTE: perf, a known time zone, not looked up.
    return move(this, "UTC", keepLocalTime);
  }

  /**
   * @internal
   */
  local(keepLocalTime?: boolean): yuga.Yuga {
    return move(this, undefined, keepLocalTime);
  }

  /**
   * @internal
   */
  isUTC(): boolean {
    return this.$z === "UTC";
  }

  /**
   * @internal
   */
  toDate(): Date {
    return new Date(this.valueOf());
  }

  /**
   * @internal
   */
  toTemporal(): Temporal.ZonedDateTime {
    // NOTE: In the instance's calendar. One Temporal doesn't have stays ISO's, and an invalid
    // instance has no value to move (`null`). A registered calendar is ISO's too, whatever its id
    // (see `yugajs/addons/custom-chronology`). perf, ISO's is returned as it is: `withCalendar`
    // made this 10 times slower.
    if (this.$k !== "iso8601")
      try {
        return this.$T!.withCalendar(this.$k);
      } catch {}

    return this.$T!;
  }

  /**
   * @internal
   */
  toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string {
    if (!this.$v) return "Invalid Date";

    const zoned = this.toTemporal();

    // NOTE: Temporal's, the calendar is named since it refuses a locale of another one. Its narrow
    // no-break spaces are written as spaces, only some engines have them. A locale or options it
    // throws for give `toString`'s text.
    try {
      return zoned
        .toLocaleString(
          locales ?? this.$l,
          zoned.calendarId === "iso8601" ? options : { calendar: zoned.calendarId, ...options }
        )
        .replaceAll("\u202f", " ");
    } catch {
      return this.toString();
    }
  }

  /**
   * @internal
   */
  valueOf(): number {
    return this.$e;
  }

  /**
   * @internal
   */
  toISOString(keepOffset?: boolean): string {
    let epoch = this.$e;
    let offset = "Z";

    // NOTE: At the offset in whole minutes, the wall clock moves by it so the string is the same
    // moment (Moment.js's).
    if (keepOffset && this.$v) {
      const minutes = Math.trunc(secondsOf(this) / 60);

      epoch += minutes * 6e4;
      offset = offsetText(minutes);
    }

    return utcString(epoch, finer(this, offset));
  }

  /**
   * @internal
   */
  toJSON(): string {
    return this.$v ? this.toString() : <never>null;
  }

  /**
   * @internal
   */
  toString(): string {
    if (!this.$v) return "Invalid Date";
    // NOTE: Temporal's text, with the offset, the time zone and the calendar, so it reads back.
    // Temporal writes the calendars (and knows which of them it has), ISO's is written here: 4 times
    // as fast.
    if (this.$k !== "iso8601") return this.toTemporal().toString();

    const seconds = secondsOf(this);
    // NOTE: The fraction without trailing zeros, none at all for a whole second.
    const wall = utcString(this.$e + seconds * 1e3, pad(this.$n, 6)).replace(/\.?0+$/, "");
    // NOTE: An offset with seconds is rounded to the nearest minute, a half away from zero.
    const minutes = Math.sign(seconds) * Math.round(Math.abs(seconds) / 60);

    return `${wall}${offsetText(minutes)}[${this.$z ?? systemZoneId(this.$e)}]`;
  }
}

const prototype: yuga.Mutable = Yuga.prototype;

prototype.or = <yuga.ContractOr<Yuga, yuga.Yuga, yuga.Yuga.Reason>>(
  (<object>function (this: yuga.Yuga, fallback: object | null): object | null {
    return this.$v ? this : fallback;
  })
);

prototype.$isYugaClass = true;

// NOTE: How `console.log` and `util.inspect` print instances in Node.js (`Yuga<2024-05-15T10:20:30.040-04:00
// America/New_York>`), assigned here since the key isn't a `unique symbol` TypeScript can declare.
// Development only, in production builds `console.log` shows the raw object. A `process` that isn't
// there (a browser without a bundler's replacement of `process.env.NODE_ENV`) is development.
try {
  if (
    // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
    process.env.NODE_ENV !== "production"
  )
    (<typeof prototype & Record<symbol, () => string>>prototype)[
      Symbol.for("nodejs.util.inspect.custom")
    ] = function (this: yuga.Yuga) {
      const [y, M, D, h, m, s, ms] = fieldsOf(this);

      return `Yuga<${this.$v ? `${isoYear(y!)}-${pad(M! + 1)}-${pad(D!)}T${pad(h!)}:${pad(m!)}:${pad(s!)}.${pad(ms!, 3)}${finer(this, this.offset)}` : "Invalid Date"} ${zoneOf(this)}>`;
    };
} catch {}

// NOTE: The time of a `Date`, `undefined` for anything else.
const dateTime = (value: yuga.Parsable): number | undefined =>
  isDate(value) ? timeOf(value) : undefined;

// NOTE: The class of each factory, so `with` can read the addons of a factory it's given.
const classes = new WeakMap<object, typeof Yuga>();

/**
 * An addon installed with its config. The config has the type its own addon takes, which is any
 * type: it is only stored, compared and handed back.
 */
// oxlint-disable-next-line typescript/no-restricted-types -- any value an addon declares as config
type Install = readonly [addon: Addon<never>, config: unknown];

/**
 * Makes a factory on its own class (a subclass of core's, or core's own for the root), with its own
 * hooks, settings and format tokens.
 *
 * @param parent - The factory it's made from by `with`, its settings are copied.
 * @param changes - What differs from the parent's (see `yuga.$.derive`).
 * @param family - The factories made from one `with` by changing settings, by their settings.
 */
const make = (
  Class: typeof Yuga,
  parent?: typeof Yuga,
  changes?: Settings & { k: string },
  family?: Map<string, yuga.Factory>
): yuga.Factory => {
  // NOTE: `changes` has every setting (see `yuga.$.derive`), `k` among them is read from `$`.
  const settings: Settings = { ...(parent?.s ?? { l: "en", z: undefined }), ...changes };
  const $ = createUtils(settings);
  const { parse: coreParse, zone: coreZone } = $;

  // NOTE: The default chronology (`yuga.chronology(id)`, a locale tag with a calendar) is a setting
  // too, the addons installed again never see the parent's.
  if (parent) $.calendar.id = changes ? changes.k : parent.$.calendar.id;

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
        : isUndefined(parsable)
          ? Date.now()
          : dateTime(parsable)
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
    preset: string | boolean | undefined,
    strict: boolean | undefined,
    utc?: boolean
  ): yuga.Yuga | yuga.Factory => {
    // NOTE: A number is no format: `Array#map` passes the index, and the array where a locale goes.
    if (typeof template === "number") template = preset = undefined;
    // NOTE: A factory given to a factory combines them, see `with`. Only here, a number and a
    // `Date` never get this far (perf).
    // NOTE: `utc` casts the result, its type has no factory (a factory given to it is a type error).
    return typeof parsable === "function" && classes.has(parsable)
      ? yuga.with(<yuga.Factory>parsable)
      : new Class({
          parsable,
          format: template,
          locale: typeof preset === "boolean" ? undefined : preset,
          strict: preset === true || strict,
          utc,
        });
  };

  const yuga = <yuga.Factory>(
    ((
      parsable?: yuga.Parsable,
      options?: string | readonly string[] | yuga.Options,
      preset?: string | boolean,
      strict?: boolean
    ): yuga.Yuga | yuga.Factory => {
      const config = typeof options === "object" ? configOf(options, parsable) : undefined;

      return config
        ? new Class(config)
        : ((isUndefined(options) && isUndefined(preset) ? plain(parsable) : undefined) ??
            build(parsable, <string | readonly string[] | undefined>options, preset, strict));
    })
  );

  // NOTE: A factory made by `with` finds the members `augment` adds to the root one, its own win.
  if (parent) Object.setPrototypeOf(yuga, Yuga.f);

  Class.$ = yuga.$ = $;
  Class.s = settings;
  Class.f = yuga;
  Class.a = [];
  classes.set(yuga, Class);
  Class.create = (epoch, zone, localeName, chronology, nanoseconds) =>
    new Class(epoch, zone, localeName, chronology, nanoseconds);

  // NOTE: The method an addon wraps. Core's is one holder for every factory, and it holds core's own
  // method: `augment` changes the outermost method of each class once, so a wrapper that calls
  // its `previous` isn't augmented twice (`augment` fills the holders before it changes core's).
  // The one another addon set before is this class's own.
  $.previous = <Name extends yuga.MethodName<yuga.Yuga>>(name: Name) =>
    // NOTE: A holder is kept under the name of the method it holds.
    <{ f: yuga.Yuga[Name] }>(
      (Object.hasOwn(Class.prototype, name)
        ? { f: Class.prototype[name] }
        : (coreMethods[name] ??= { f: Yuga.prototype[name] }))
    );

  // NOTE: The same for addons (`yuga.$.epoch`), core calls its own.
  let asked: yuga.Config;

  $.epoch = (that: yuga.Parsable): number =>
    isYuga(that)
      ? that.$e
      : (plainEpoch(that) ?? $.parse((asked = { parsable: that }), $.zone(asked)));

  yuga.isYuga = isYuga;
  // NOTE: Each addon that defines something globally adds a handler for its key (`$.definers`).
  const definers: Record<string, ((data: object) => void) | undefined> = ($.definers =
    Object.create(null));

  yuga.define = (definitions) => {
    for (const key in definitions) {
      const definer = definers[key];

      if (definer) definer((<Record<string, object>>definitions)[key]!);
      else
        try {
          // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
          if (process.env.NODE_ENV !== "production") {
            // NOTE: Not `console.warn(`, the built code has no logging call of its own.
            const { warn } = console;

            warn(
              `yugajs: define() ignored "${key}": this factory lacks the addon that reads it (\`locales\` for locales, \`customChronology\` for calendars, \`recurrence\` for zones). Call it on a factory that has it.`
            );
          }
        } catch {}
    }

    return null;
  };

  /**
   * A factory with the same addons (each installed again with its config, a class and hooks of its
   * own), and the settings of `patch`. The factory is never changed after this, so `with` caches
   * it.
   */
  const fork = (
    installs: Install[],
    patch?: Settings & { k: string },
    group?: Map<string, yuga.Factory>
  ): yuga.Factory => {
    // NOTE: Every factory is a subclass of core's own class with its list installed again, the
    // parent's then the new ones, so the prototype chain stays 2 deep and nothing wraps twice. An addon
    // that throws is the caller's own code, its throw reaches them.
    //
    // NOTE: The class of the factory, a function the same as `class extends Yuga {}` (the
    // constructor and the statics are inherited), see `initialize`. A function has no construct
    // signature, it is made a class below.
    //
    // NOTE: The key names it `Yuga`, as core's class: the minifier renames a function's own name (it
    // keeps classes'), and `util.inspect` and `console.log` print that name.
    const { Yuga: made } = {
      Yuga: function (
        this: Yuga,
        config: yuga.Config | number,
        zone?: string,
        localeName?: string,
        chronology?: string,
        nanoseconds?: number
      ) {
        initialize(<Writable>(<yuga.Yuga>this), config, zone, localeName, chronology, nanoseconds);
      },
    };
    const Child = <typeof made & typeof Yuga>made;

    Object.setPrototypeOf(Child, Yuga);
    Object.setPrototypeOf(Child.prototype, Yuga.prototype);
    const child = make(Child, Class, patch, group);

    Child.a = installs;

    // NOTE: The part of `when` that `owner` has for `partner`. Own keys only, an id such as
    // "toString" is no part.
    const pair = ([owner, config]: Install, [partner]: Install) => {
      for (const id in owner.when)
        if (id === partner.id)
          (<{ [id: string]: (context: never) => void }>owner.when)[id]!(<never>{
            Class: Child,
            yuga: child,
            config,
          });
    };

    for (const [at, install] of installs.entries()) {
      const [addon, config] = install;

      // NOTE: `never` is what every addon's own config type accepts (see `AnyAddon`).
      addon.install(<never>{ Class: Child, yuga: child, config });

      // NOTE: The parts of a pair run as soon as both are installed, the pairs of an addon in the
      // order of the others, so the ones of what it `requires` come before its own.
      for (const earlier of installs.slice(0, at)) {
        pair(earlier, install);
        pair(install, earlier);
      }
    }

    // NOTE: Only `augment` sets it.
    onFactory.f?.(Child);

    // NOTE: Until then, the factories made are counted for the warning of `augment` (which checks
    // the environment itself, reading `process.env` here costs about 200 ns a call).
    if (!onFactory.f) onFactory.n = (onFactory.n ?? 0) + 1;

    return child;
  };

  // NOTE: Used by the setters that return a factory (`locale`, `chronology`, `tz.default`). The
  // factory itself when nothing differs.
  // NOTE: Once per settings (the same call gives the same factory, a factory is never changed), shared
  // by the factories made from one another by changing settings (`a.locale("fr").locale("en")` is
  // `a` when `"en"` was chosen for `a`). One for each combination asked for: a locale, a zone and a
  // chronology are asked for as needed, a program that makes them from user input has the one per
  // value it gets.
  const derived = family ?? new Map<string, yuga.Factory>();

  // NOTE: The packs loaded are part of what a factory is (`i` names them), two with different packs
  // are never one.
  derived.set(`${settings.l}|${settings.z}|${$.calendar.id}|${settings.i}`, yuga);
  $.family = derived;

  $.derive = (patch) => {
    const l = patch.l ?? settings.l;
    const z = patch.z === undefined ? settings.z : (patch.z ?? undefined);
    const k = patch.k ?? $.calendar.id;
    const i = patch.i ?? settings.i;
    const key = `${l}|${z}|${k}|${i}`;

    if (l === settings.l && z === settings.z && k === $.calendar.id && i === settings.i)
      return yuga;

    let found = derived.get(key);

    if (!found)
      derived.set(
        key,
        (found = fork([...Class.a], { l, z, k, i, p: patch.p ?? settings.p }, derived))
      );

    return found;
  };

  const slow = (args: yuga.WithEntry<never>[]): yuga.Factory => {
    // NOTE: perf, an addon installed already without a config (the ones it requires are there
    // too) leaves the factory as it is, no need for the lists and the map below.
    // NOTE: A factory or a tuple is never an installed addon, they go the long way.
    if (args.length === 1)
      for (const [installed, config] of Class.a)
        if (installed === args[0] && isUndefined(config)) return yuga;

    // NOTE: Any number of addons, or `[addon, config]`.
    const pairs: [...Install, isDependency?: boolean][] = [];
    // NOTE: The `[addon, config]` of the call win over a bare mention and over a dependency's
    // default, whatever the order, the last of one addon wins.
    const explicit = new Map<Addon<never>, Install[1]>();

    for (const entry of args) {
      // NOTE: A factory is its addons with their configs, in order, as if given as tuples.
      const factory = classes.get(<object>entry);

      if (factory) {
        // NOTE: One without a config there (a dependency, a bare mention) is a dependency here:
        // the config of the one installed already stays.
        for (const [addon, config] of factory.a) {
          pairs.push([addon, config, config === undefined]);
          if (config !== undefined) explicit.set(addon, config);
        }

        continue;
      }

      const [addon, config] = Array.isArray(entry) ? entry : [entry];

      // NOTE: A config that isn't in a tuple, the mistake of `with(addon, config)`. Development only,
      // a production build fails when it calls the value. Thrown outside the `try`, which is for a
      // `process` that isn't there.
      let misplaced = false;

      try {
        // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
        if (process.env.NODE_ENV !== "production")
          misplaced = !(<Partial<Addon<never>> | undefined>(<object>addon))?.install;
      } catch {}

      if (misplaced)
        throw new TypeError(
          typeof addon === "function"
            ? oldForm
            : "yugajs: with() takes addons and factories. An addon's config goes in a tuple with it: with([addon, config])."
        );

      pairs.push([addon, config]);
      if (Array.isArray(entry)) explicit.set(addon, config);
    }

    const installs = [...Class.a];
    const visited = new Set<Addon<never>>();
    let changed = false;

    // NOTE: A dependency first, one that's installed already (with any config) stays as it is,
    // unless the call has a config for it. An addon met twice (a cycle) is skipped. An addon's own
    // throw reaches the caller.
    const add = (addon: Addon<never>, config?: Install[1], isDependency?: boolean) => {
      if (visited.has(addon)) return;

      visited.add(addon);

      if (explicit.has(addon)) {
        config = explicit.get(addon);
        isDependency = false;
      }

      const at = installs.findIndex(([installed]) => installed === addon);

      if (at < 0) {
        for (const dependency of addon.requires ?? [])
          add(<Addon<never>>dependency, undefined, true);

        try {
          // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
          if (process.env.NODE_ENV !== "production") {
            if (installs.some(([other]) => other.id === addon.id)) {
              const { warn } = console;

              warn(
                `yugajs: two addons of one factory have the id "${addon.id}". A \`when\` can't tell them apart, give each its own.`
              );
            }
          }
        } catch {}

        installs.push([addon, config]);
        changed = true;
      } else if (!isDependency && installs[at]![1] !== config) {
        installs[at] = [addon, config];
        changed = true;
      }
    };

    for (const [addon, config, isDependency] of pairs) add(addon, config, isDependency);

    if (!changed) return yuga;

    return fork(installs);
  };

  // NOTE: The factories `with(addon)` made, by the addon (only a bare addon has no config, a tuple or
  // a factory is made every time). A factory never changes, so the same call has the same factory.
  let made: WeakMap<object, yuga.Factory> | undefined;

  yuga.with = <yuga.Factory["with"]>((...args: yuga.WithEntry<never>[]) => {
    const [only] = args;

    // NOTE: perf, a repeated call is one lookup.
    if (args.length === 1) {
      const cached = made?.get(<object>only);

      if (cached) return cached;
    }

    if (args.length === 1 && (<Partial<Addon<never>> | undefined>only)?.install) {
      const factory = slow(args);

      (made ??= new WeakMap()).set(<object>only, factory);

      return factory;
    }

    // NOTE: `a.with(b, c)` is `a.with(b).with(c)`, through the cache.
    if (
      args.length > 1 &&
      args.every((entry) => (<Partial<Addon<never>> | undefined>entry)?.install)
    )
      return args.reduce<yuga.Factory>((factory, entry) => factory.with(<never>entry), yuga);

    return slow(args);
  });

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
      default: (zone?: string | null) =>
        zone === undefined ? (settings.z ?? null) : $.derive({ z: defaultZone(settings, zone) }),
    }
  ) as yuga.Factory["tz"];

  yuga.utc = (
    parsable?: yuga.Parsable,
    template?: string | readonly string[],
    preset?: string | boolean,
    strict?: boolean
  ) => {
    const instance = <yuga.Yuga>build(parsable, template, preset, strict, true);

    // NOTE: An instance and a zoned date time keep their time zone as a parsable (`config.utc`
    // doesn't move them, `yuga(instance, { utc: true })` keeps it, as in Day.js).
    return instance.$z === "UTC" ? instance : instance.utc();
  };

  return yuga;
};

const yuga: yuga.Factory = make(Yuga);

declare const idsOf: unique symbol;
declare const isFactory: unique symbol;
declare const invalid: unique symbol;

declare namespace yuga {
  /**
   * What makes a value of a factory with more addons assignable to the type of one with fewer, and
   * not the other way. The ids are in what a member takes and what it returns, which the compiler
   * reads as invariant, so a mapped type over the ids marks them as not reliably measured and it
   * compares the members instead. But an addon that adds no member (`lenientParse`) would then be
   * lost: every id is a required key, so a value with fewer ids lacks a key the type with more
   * has.
   *
   * NOTE: In types only, the key of this brand (`[idsOf]`) is optional and never exists. Durations,
   * intervals and recurrences have their own (`$ids`).
   */
  export type IdsOf<Ids extends string> = { [Id in Ids]: true };

  /**
   * The mark of every invalid type, in types only.
   */
  export interface InvalidBrand {
    readonly [invalid]: true;
  }

  /**
   * A value that may be valid or not. Each kind names its own: `Yuga.Unchecked`,
   * `Duration.Unchecked` and so on.
   */
  export type OrInvalid<Value, Invalid> = Value | Invalid;

  /**
   * The valid values of `T`, `Base` when it has none (`T` is an invalid type alone).
   */
  export type ValidOf<T, Base = never> = [Exclude<T, InvalidBrand>] extends [never]
    ? Base
    : Exclude<T, InvalidBrand>;

  /**
   * What every value yuga creates has, valid or not (`Base` is its plain valid type). An addon's
   * own kind of value extends it, and its invalid type extends `InvalidValue`.
   */
  export interface Checkable<Base> {
    /**
     * The value when it's valid, and `fallback` when it isn't: a valid value of the same type or
     * `null`.
     *
     * @example
     *   ```ts
     *   yuga(input).or(yuga()).toISOString();
     *   yuga(input).or(null)?.toISOString() ?? "No date";
     *   ```;
     */
    or<This, Fallback extends ValidOf<This, Base> | null>(
      this: This,
      fallback: Fallback
    ): Exclude<This, InvalidBrand> | Fallback;
  }

  /**
   * `N`, or its base type when it's branded (`number & { __days: true }`): such a type has any
   * value, it isn't an amount written in the code. A member of a numeric enum is one, it is given
   * as its number: TypeScript says `number extends` the member itself.
   */
  export type Unbranded<N> = N extends number
    ? [Exclude<keyof N, keyof number>] extends [never]
      ? `${N}` extends `${infer Digits extends number}`
        ? Digits
        : number
      : number
    : N extends bigint
      ? [Exclude<keyof N, keyof bigint>] extends [never]
        ? N
        : bigint
      : N;

  /**
   * `Valid` for an amount that is written in the code (`5`, a `const`, an object `as const`: `N` is
   * its literal type), and `Unchecked` for any `number`, which may be `NaN`. For creating a value
   * from amounts (`yuga.duration`).
   */
  export type Written<N extends number, Valid, Unchecked> =
    number extends Unbranded<N> ? Unchecked : Valid;

  // NOTE: For a parameter that holds amounts (an object): intersected, it takes only written ones.
  export type WrittenOnly<N extends number> = Written<
    N,
    // oxlint-disable-next-line typescript/no-empty-object-type -- an empty part of an intersection
    {},
    never
  >;

  /**
   * `N` when it's written in the code, `never` for any `number` or `bigint`: the parameter of the
   * signature that gives a valid value, the next one takes the rest and gives one that may be
   * invalid. A generic `N` takes that one too.
   */
  export type Literal<N extends number | bigint> =
    number extends Unbranded<N> ? never : bigint extends Unbranded<N> ? never : N;

  /**
   * What the class of a kind of value implements, so TypeScript checks it has `isValid()`, `or()`
   * and `reason`. An addon that creates its own kind of value declares `or` as a field with no
   * run-time code and assigns it on the prototype.
   *
   * @example
   *   ```ts
   *   class Week implements yuga.ValueClass<Week, "unreadable"> {
   *     declare or: yuga.ValueClass<Week, "unreadable">["or"];
   *
   *     constructor(readonly number: number) {}
   *
   *     get reason(): "unreadable" | null {
   *       return Number.isNaN(this.number) ? "unreadable" : null;
   *     }
   *
   *     isValid(): boolean {
   *       return this.reason === null;
   *     }
   *   }
   *   Week.prototype.or = function <This, F>(this: This, fallback: F) {
   *     return (<Week>this).isValid() ? <Exclude<This, yuga.InvalidBrand>>this : fallback;
   *   };
   *   ```;
   */
  export interface ValueClass<Base, Reason extends string> extends Checkable<Base> {
    isValid(): boolean;

    /**
     * Why the value is invalid, `null` when it's valid.
     */
    readonly reason: Reason | null;
  }

  /**
   * The type of `or()` of `Class`, and a check that `Class` has the whole contract, `ValueClass`:
   * TypeScript refuses a class that leaves a member out. For the kinds of yuga itself, whose
   * published types hide `reason`, so they can't write `implements`.
   */
  export type ContractOr<
    Class extends ValueClass<Base, Reason>,
    Base,
    Reason extends string,
  > = Class["or"];

  /**
   * A value that can't be used as a valid one: `isValid()`, `or()` and `reason`. At run time it has
   * every member of a valid value, and they give what they always gave.
   */
  export interface InvalidValue<Base, Reason extends string> extends Checkable<Base>, InvalidBrand {
    isValid(): this is never;

    /**
     * Why the value is invalid.
     */
    readonly reason: Reason;
  }

  export interface YugaMembers<Ids extends string = never> extends Checkable<yuga.Yuga> {
    readonly [idsOf]?: IdsOf<Ids>;

    /**
     * The class of the instance, `constructor.f` is the factory it belongs to (`yuga.with`).
     */
    readonly constructor: YugaClass<Ids>;

    /**
     * The year, `NaN` when invalid (as every number field).
     */
    readonly year: number;

    /**
     * The month, 1 to 12 (a calendar of another addon can have more).
     */
    readonly month: number;

    /**
     * The day of the month.
     */
    readonly day: number;

    /**
     * The day of the week, 1 (Monday) to 7 (Sunday).
     */
    readonly dayOfWeek: number;

    readonly hour: number;

    readonly minute: number;

    readonly second: number;

    readonly millisecond: number;

    /**
     * The microsecond within the millisecond, 0 to 999, the same as Temporal's.
     */
    readonly microsecond: number;

    /**
     * The nanosecond within the microsecond, 0 to 999, the same as Temporal's.
     */
    readonly nanosecond: number;

    readonly quarter: number;

    readonly daysInMonth: number;

    /**
     * The offset from UTC, written as Temporal's (`"-04:00"`).
     */
    readonly offset: string;

    /**
     * The IANA time zone (the system's when it has none of its own).
     */
    readonly timeZoneId: string;

    /**
     * The calendar (`"iso8601"`).
     */
    readonly calendarId: string;

    /**
     * The name of the locale (`"en"`).
     */
    readonly localeName: string;

    /**
     * Whether the two dates are the same moment (to the nanosecond), in the same time zone and of
     * the same calendar. `isSame` compares the moment only, or a unit of it: use it to ask whether
     * two dates are the same time, `equals` to ask whether they are the same value. The locale
     * doesn't count.
     *
     * Time zones are the same as in `Temporal`: names of one zone (`"Asia/Calcutta"` and
     * `"Asia/Kolkata"`) are equal, two zones that only agree on the offset aren't. Every name of
     * UTC is `"UTC"`, `"+00:00"` too.
     *
     * @example
     *   yuga().equals(yuga().tz("Asia/Tokyo")); // false
     *
     * @param that - Read the same as `yuga(that)`, a date is taken as it is.
     *
     *   The calendar of a `Temporal.ZonedDateTime` is compared with the one of `toTemporal()`, so
     *   `date.equals(date.toTemporal())` is `true` in every calendar.
     *
     *   NOTE: An invalid date equals nothing, itself included.
     */
    equals(that: yuga.Parsable<Ids>): boolean;

    /**
     * Creates a clone of the current `Yuga` class.
     *
     * NOTE: Yuga doesn't support mutability, this function is ported from `Moment.js` & `Day.js`.
     * While `Day.js` does default to immutability, plugins such as `badMutable` allow it, `Yuga`
     * does not provide such addons.
     */
    clone(): Yuga<Ids>;

    /**
     * Adds an amount of a unit (milliseconds by default), Day.js's `add`.
     *
     * - `y`, `Q` and `M` move the wall clock and clamp the date to the end of the month (Jan 31 + 1
     *   month is Feb 29 in 2024).
     * - `w` and `d` (or `D`) move the wall clock by whole days, keeping the time of day across DST.
     * - A fraction of those units is absolute time after the whole amount (`1.5` months is a month,
     *   then 15 days of 24 hours), with a day of 24 hours, a week of 7 days, a month of 30 days and
     *   a year of 365 days, the same as `yugajs/addons/interval`. A quarter is 3 months, a half of
     *   it a month and 15 days, where Luxon's fraction of a quarter is of 91 days. Temporal throws
     *   for a fraction.
     * - `h`, `m`, `s` and `ms` are absolute time (an hour across DST is 60 minutes later). `us` and
     *   `ns` (`microsecond`, `nanosecond`) are absolute time too. Fractions of all of these are
     *   kept to the nearest nanosecond, a half away from zero.
     *
     * NOTE: Units are case-insensitive. Lowercase `q` is a quarter (Day.js adds milliseconds). An
     * unknown unit (Day.js adds milliseconds), or a value that isn't a number (a bigint is its
     * number), is an invalid instance.
     *
     * NOTE: In the types, an amount written in the code (`1`, a `const`) gives a valid date, and a
     * `number` or `bigint` gives one that may be invalid. To walk over days without a check per
     * step, iterate an interval of `yugajs/addons/interval`.
     *
     * @example
     *   yuga("2024-01-31").or(null)?.add(1, "month"); // 2024-02-29
     */
    add<N extends number | bigint>(value: Literal<N>, unit?: Unit): Yuga<Ids>;
    add(value: number | bigint, unit?: Unit): yuga.Yuga.Unchecked<Ids>;
    /**
     * A unit from a `string` variable may be no unit, so the result may be invalid.
     */
    add<U extends string>(
      value: number | bigint,
      unit: string extends U ? U : never
    ): yuga.Yuga.Unchecked<Ids>;

    /**
     * Subtracts an amount of a unit, `add` with the value negated.
     *
     * @example
     *   yuga("2024-03-31").or(null)?.subtract(1, "M"); // 2024-02-29
     */
    subtract<N extends number | bigint>(value: Literal<N>, unit?: Unit): Yuga<Ids>;
    subtract(value: number | bigint, unit?: Unit): yuga.Yuga.Unchecked<Ids>;
    subtract<U extends string>(
      value: number | bigint,
      unit: string extends U ? U : never
    ): yuga.Yuga.Unchecked<Ids>;

    /**
     * Whether the instance is a date, not "Invalid Date". Only a value that may be invalid needs
     * the check: `yuga(text)`, a number, a `Date`. A valid one can still be invalid at run time,
     * after `add(NaN, "day")` or past the largest date.
     */
    isValid(): this is Yuga<Ids>;

    /**
     * The same moment in another time zone (an IANA name, or an offset such as `"+05:30"`).
     *
     * @example
     *   ```ts
     *   yuga("2024-05-15T10:00:00Z").or(null)?.tz("Asia/Tokyo").hour; // 19
     *   ```
     *
     *   NOTE: An unknown time zone is an invalid instance (Day.js and Temporal throw a `RangeError`).
     *
     * @param keepLocalTime - Keep the wall clock rather than the moment (`10:00` in New York
     *   becomes `10:00` in Tokyo). In a wall clock the time zone repeats, the instance's offset is
     *   kept when the time zone has it (its own time zone is a no-op).
     */
    tz<Zone extends string>(
      zone: string extends Zone ? never : Zone,
      keepLocalTime?: boolean
    ): Yuga<Ids>;
    /**
     * A time zone from a `string` variable may be unknown, so the result may be invalid.
     */
    tz(zone: string, keepLocalTime?: boolean): yuga.Yuga.Unchecked<Ids>;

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
     * Formats to a Date class equivalent value of the class.
     */
    toDate(): Date;

    /**
     * The `Temporal.ZonedDateTime` of the instance (its time zone, the system's when it has none,
     * and its calendar), exact to the nanosecond.
     *
     * NOTE: Two calls give equal values, not always the same object. A calendar of
     * `yugajs/addons/custom-chronology`, which Temporal doesn't have, gives the ISO one.
     */
    toTemporal(): Temporal.ZonedDateTime;

    /**
     * Get the number of milliseconds since the Unix Epoch of the Yuga class.
     *
     * NOTE: Equivalent to `yuga().toDate().valueOf()`, `NaN` when invalid.
     */
    valueOf(): number;

    /**
     * Formats to an ISO 8601 string in UTC with milliseconds (`"2024-05-15T10:00:00.000Z"`), or at
     * the instance's own offset with `keepOffset` (`"2024-05-15T12:00:00.000+02:00"`, Moment.js's
     * `toISOString(true)`).
     *
     * A date with microseconds or nanoseconds has their digits too, without trailing zeros
     * (`"2024-05-15T10:00:00.000000001Z"`).
     *
     * NOTE: Otherwise equivalent to `yuga().toDate().toISOString()`, `"Invalid Date"` when invalid
     * (`Date` and Day.js throw a `RangeError`). The time zone and the calendar aren't in the
     * string, they are in `toString()`'s.
     */
    toISOString(keepOffset?: boolean): string;

    /**
     * The text of `toString()` (used by `JSON.stringify`, which gets `null` for an invalid date).
     *
     * NOTE: For a server or a column that takes only UTC (`Z`), use `toISOString()`.
     */
    toJSON(): string;

    /**
     * The text of `toTemporal().toString()` (ISO 8601 and RFC 9557): the wall clock, the offset,
     * the time zone and, unless it is ISO's, the calendar
     * (`"2024-05-15T06:00:00-04:00[America/New_York]"`), "Invalid Date" when invalid. `yuga()`
     * reads it back to the same moment, time zone and calendar (another calendar than ISO's needs
     * `yugajs/addons/chronology`). The locale isn't in the text.
     *
     * NOTE: As Temporal, an offset with seconds (before time zones) is written to the nearest
     * minute, a year outside of 0000-9999 with a sign and 6 digits.
     */
    toString(): string;

    /**
     * The date and time in a locale's words, in the instance's time zone and calendar, the same as
     * `Temporal.ZonedDateTime#toLocaleString` (`"5/15/2024, 6:00:00 AM EDT"`), "Invalid Date" when
     * invalid. A locale or options that are refused (`timeZone`) give the text of `toString()`.
     * With core alone in Node.js it is `Temporal`'s, whose patterns differ from
     * `Intl.DateTimeFormat`'s in some locales (with the `locales` addon, options of a field, a
     * style, an hour cycle or an era write `Intl`'s).
     *
     * @example
     *   yuga().toLocaleString("he-IL", { dateStyle: "full" });
     *
     * @param locales - The instance's locale by default.
     */
    toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string;
  }

  /**
   * The type of an instance. `Yuga<Ids>` is the instance of a factory with the addons `Ids` (their
   * ids, see `AddonKinds`): core's members plus what each addon adds to an instance, and what
   * returns an instance returns the same type. `Yuga` is plain core.
   *
   * NOTE: An alias of `YugaMembers` (core's members) and the kinds, since an interface can't extend
   * what depends on the type parameter.
   */
  export type Yuga<Ids extends string = never> = YugaMembers<Ids> &
    Kinds<Ids, "Yuga"> &
    OpenMembers<Ids>;

  export namespace Yuga {
    /**
     * A date that is valid or not, what reading gives: check it with `isValid()` or `or()`.
     *
     * @example
     *   ```ts
     *   function label(date: yuga.Yuga.Unchecked): string {
     *     return date.or(null)?.toISOString() ?? "No date";
     *   }
     *   ```;
     */
    export type Unchecked<Ids extends string = never> = OrInvalid<yuga.Yuga<Ids>, Invalid>;

    /**
     * Why a date is invalid: `"unknown-zone"` for an unknown time zone, `"unknown-calendar"` for
     * text or a `Temporal` value in a calendar that isn't read, `"unreadable"` for text or a value
     * that can't be read (a year past the range of dates too), `"out-of-range"` for a number or a
     * `Date` (`NaN` too) or a result past the range of dates, `"skipped-time"` and
     * `"repeated-time"` for a wall clock that `disambiguation: "reject"` of
     * `yugajs/addons/disambiguation` refuses.
     */
    export type Reason =
      | "unreadable"
      | "out-of-range"
      | "unknown-zone"
      | "unknown-calendar"
      | "skipped-time"
      | "repeated-time";

    /**
     * A date that can't be used until it's checked: `yuga(text)` gives a `Yuga | Yuga.Invalid`.
     * It's the same for every factory.
     */
    export interface Invalid extends InvalidValue<yuga.Yuga, Reason> {}
  }

  /**
   * What is read without a check: a date of yuga and the `Temporal` types.
   */
  export type Known<Ids extends string = never> =
    | Yuga
    | Yuga<Ids>
    | Temporal.ZonedDateTime
    | Temporal.Instant
    | Extract<
        Inputs<Ids>,
        | Temporal.PlainDate
        | Temporal.PlainDateTime
        | Temporal.PlainYearMonth
        | Temporal.PlainMonthDay
      >;

  /**
   * The types of the values a factory makes, `never` for a kind it lacks the addon of.
   *
   * @example
   *   ```ts
   *   import { yuga } from "yugajs";
   *   import { duration } from "yugajs/addons/duration";
   *   import { format } from "yugajs/addons/format";
   *
   *   const dates = yuga.with(format, duration);
   *   type Dates = yuga.Of<typeof dates>;
   *   const label = (date: Dates["Yuga"], length: Dates["Duration"]) =>
   *   `${date.format("YYYY")} ${length.toISOString()}`;
   *   ```
   */
  export type Of<F extends { unix: (value: number) => yuga.Yuga.Unchecked }> = {
    Yuga: Exclude<ReturnType<F["unix"]>, InvalidBrand>;
    Duration: F extends { duration: (...args: never[]) => infer R }
      ? Exclude<R, InvalidBrand>
      : never;
    Interval: F extends { interval: (...args: never[]) => infer R }
      ? Exclude<R, InvalidBrand>
      : never;
    Recurrence: F extends { recurrence: (...args: never[]) => infer R }
      ? Exclude<R, InvalidBrand>
      : never;
    PlainDate: F extends { plainDate: (...args: never[]) => infer R }
      ? Exclude<R, InvalidBrand>
      : never;
    PlainDateTime: F extends { plainDateTime: (...args: never[]) => infer R }
      ? Exclude<R, InvalidBrand>
      : never;
    PlainDateInterval: F extends { plainDate: { interval: (...args: never[]) => infer R } }
      ? Exclude<R, InvalidBrand>
      : never;
    PlainDateTimeInterval: F extends { plainDateTime: { interval: (...args: never[]) => infer R } }
      ? Exclude<R, InvalidBrand>
      : never;
  };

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
     * @param localeName - The name of a registered locale, the factory's locale by default.
     * @param chronology - The calendar (Temporal's id, see `yugajs/addons/chronology`), the
     *   factory's chronology by default.
     * @param nanoseconds - The nanoseconds past `epoch`, an integer from 0 to 999,999 (0 by
     *   default). Anything else is an invalid instance, and so is any but 0 at the last millisecond
     *   of the range (+8.64e15).
     */
    create(
      epoch: number,
      zone: string | undefined,
      localeName?: string,
      chronology?: string,
      nanoseconds?: number
    ): yuga.Yuga<Ids>;
  }

  export interface Config {
    parsable?: Parsable | undefined;
    /**
     * The format of a string parsable (`"DD/MM/YYYY HH:mm"`), or a list of formats where the first
     * that reads the whole text, else the first that parses, wins. Needs
     * `yugajs/addons/custom-parse-format`, strings with a format are invalid without it (see
     * `yuga.$.parseFormatted`).
     */
    format?: string | readonly string[] | undefined;
    /**
     * Strict format parsing, a string that doesn't format back to itself is invalid (see `format`).
     */
    strict?: boolean | undefined;
    /**
     * Use the `"UTC"` time zone instead of the system's, parsables that have a time zone of their
     * own (Yuga instances, `Temporal.ZonedDateTime`) keep it.
     */
    utc?: boolean | undefined;
    /**
     * The time zone of the instance (an IANA name, or an offset such as `"+05:30"`), it takes
     * precedence over `utc` and the time zone of the parsable. Wall-clock values are read in it. An
     * unknown time zone is an invalid instance (in the default time zone).
     */
    zone?: string | undefined;
    /**
     * The locale of the instance, a name (see `yuga.locale` of `yugajs/addons/locales`, ignored
     * without it; `yuga.define({ locales })` registers a locale of your own). By default the locale
     * of a parsed instance, or the factory's: a locale chosen on the factory (`yuga.locale(tag)`)
     * wins over the instance's. A calendar in the name (`"he-u-ca-hebrew"`) is the chronology of
     * `yugajs/addons/chronology`, ignored without it.
     */
    locale?: string | undefined;
  }

  /**
   * What the options of a valid reading can't have: `disambiguation: "reject"` of
   * `yugajs/addons/disambiguation` refuses a `Temporal.PlainDateTime` too.
   */
  export type Sure<Ids extends string> = "disambiguation" extends keyof Options<Ids>
    ? { disambiguation?: "compatible" | "earlier" | "later" | undefined }
    : object;

  /**
   * The options of `yuga(parsable, options)` of a factory with the addons `Ids`: the fields of
   * `Config` but the parsable, plus the ones each addon adds (their `Options` kind: `locale`,
   * `format` and `strict` are theirs, without the addon they do nothing).
   */
  export type Options<Ids extends string = never> = Omit<
    Config,
    "parsable" | "chronology" | "locale" | "format" | "strict"
  > &
    Kinds<Ids, "Options"> &
    ("disambiguation" extends Ids ? object : { disambiguation?: undefined });

  /**
   * What `yuga.define` takes, by kind. Empty in core: each addon that has global data adds its key
   * by declaration merging (`locales`, `calendars`), and a handler (`yuga.$.definers`).
   */
  // oxlint-disable-next-line typescript/no-empty-object-type
  export interface Definitions<
    Ids extends string = never,
    // oxlint-disable-next-line no-unused-vars
    W extends number = number,
    // oxlint-disable-next-line no-unused-vars
    Y extends number = number,
  > {}

  export interface FactoryMembers<Ids extends string = never> {
    readonly [idsOf]?: IdsOf<Ids>;
    // NOTE: In types only, never there at runtime: only a factory has it, so a value of a generic
    // type is never taken for one.
    readonly [isFactory]: true;

    /**
     * The helpers addons are made of, see `Utils`.
     */
    $: Utils<Ids>;

    /**
     * Create an instance, now by default (see `Parsable`). Strings without a format are ISO 8601
     * and Day.js's loose `YYYY-MM-DD HH:mm:ss.SSS` in the system's time zone. An ISO 8601 date or
     * time that doesn't exist (`2026-02-30`, `24:00`) is invalid, where Day.js rolls it over.
     *
     * @example
     *   yuga("2024-05-15 10:20");
     *   yuga("2026-02-30").isValid(); // false
     */
    (parsable?: Known<Ids>): Yuga<Ids>;
    /**
     * A factory given to a factory combines them, the same as `with(factory)`: a new factory with
     * the addons of both (the given one's configs win), or this one when nothing is new. An addon
     * or any other function is no factory, it's parsed (an invalid instance).
     *
     * @example
     *   const both = yuga.with(format)(yuga.with(isLeapYear));
     */
    <Ids2 extends string>(factory: {
      readonly [isFactory]: true;
      readonly [idsOf]?: IdsOf<Ids2>;
    }): Factory<Ids | Ids2>;
    /**
     * Create an instance with options, Day.js's `dayjs(date, { utc, locale })`. The `locale` option
     * needs `yugajs/addons/locales` (`format` installs it), `format` and `strict` need
     * `yugajs/addons/custom-parse-format`.
     *
     * @example
     *   yuga("2024-05-15 10:20", { utc: true });
     *
     * @example
     *   yuga("2024-05-15", { locale: "es" });
     */
    /**
     * Text, a number, a `Date`, `null` and the rest may not be a date. NOTE: Apart from the last
     * signature for `Array#map`, which gives an index where the options go.
     */
    (parsable?: yuga.Readable<Ids>): yuga.Yuga.Unchecked<Ids>;
    <Zone extends string>(
      parsable: Known<Ids> | undefined,
      options: Options<Ids> & { zone?: string extends Zone ? never : Zone | undefined } & Sure<Ids>
    ): Yuga<Ids>;
    /**
     * Text, a number, a `Date`, `null` and the rest may not be a date.
     */
    (parsable?: yuga.Readable<Ids>, options?: Options<Ids>): yuga.Yuga.Unchecked<Ids>;

    /**
     * Check if a value is an `Yuga` class.
     */
    // oxlint-disable-next-line typescript/no-restricted-types -- a type guard takes any value
    isYuga(that: unknown): that is yuga.Yuga.Unchecked;

    /**
     * Create a Yuga object from a Unix timestamp, 10 digits, seconds since the Unix Epoch.
     */
    unix(value: number | bigint): yuga.Yuga.Unchecked<Ids>;

    /**
     * Create an instance in a time zone (Day.js's `dayjs.tz`): wall-clock values (strings without
     * an offset, plain Temporal values) are read in it, moments (numbers, dates, instants, strings
     * with an offset) keep their moment.
     *
     * @example
     *   ```ts
     *   yuga.tz("2024-05-15 10:20", "Asia/Tokyo").or(null)?.hour; // 10
     *   yuga.tz("2024-05-15 10:20", "Asia/Tokyo").or(null)?.utc().hour; // 1
     *   ```
     *
     *   NOTE: An unknown time zone is an invalid instance (Day.js throws a `RangeError`), the same
     *   as the `zone` option.
     */
    tz: {
      <Zone extends string>(
        parsable: Known<Ids> | undefined,
        zone?: string extends Zone ? never : Zone
      ): Yuga<Ids>;
      /**
       * Text and the rest may not be a date, and a zone from a `string` variable may be unknown.
       */
      (parsable: yuga.Readable<Ids>, zone?: string): yuga.Yuga.Unchecked<Ids>;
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
       * `formatRange` and `timeZoneId` use the offset `Date` has now, and two offset changes within
       * two days that cancel out are missed.
       */
      guess(): string;
      /**
       * The time zone of the instances this factory makes that don't set one, `null` when it's the
       * system's.
       */
      default(): string | null;
      /**
       * A new factory whose default time zone (the one of new instances that don't set one) is
       * `zone`, `null` for the system's. The factory it's called on is left as it is. A zone is
       * kept even when it is the system's, it doesn't follow runtime changes to `TZ`. An unknown
       * time zone is ignored: the result is the same factory, with its default.
       *
       * @example
       *   const tokyo = yuga.tz.default("Asia/Tokyo");
       *   tokyo("2024-05-15").or(null)?.format("Z"); // "+09:00"
       */
      default(zone: string | null): Factory<Ids>;
    };

    /**
     * Create an instance in the `"UTC"` time zone (Day.js's `dayjs.utc`): wall-clock values are
     * read in UTC, a parsable with a time zone of its own (a Yuga instance,
     * `Temporal.ZonedDateTime`) is the same moment in UTC. A format, or a list of formats, needs
     * `yugajs/addons/custom-parse-format`.
     */
    utc(parsable?: Known<Ids>): Yuga<Ids>;
    /**
     * Text, a number, a `Date`, `null` and the rest may not be a date.
     */
    utc(parsable?: yuga.Readable<Ids>): yuga.Yuga.Unchecked<Ids>;

    /**
     * Defines things globally, for every factory: `yuga.define({ locales: { pirate }, calendars: {
     * "fiscal-445": calendar } })`. Each addon adds a key to `Definitions` (`locales` of
     * `yugajs/addons/locales`, `calendars` of `yugajs/addons/custom-chronology`) and handles it
     * when it's installed: a key of an addon the factory doesn't have is ignored. Returns `null`.
     * The only way to register global data, a factory is never changed by it (it makes none).
     */
    define<W extends number = number, Y extends number = number>(
      definitions: Definitions<Ids, W, Y>
    ): null;

    /**
     * A new factory with addons installed, the factory it's called on is left as it is, and calls
     * chain: `yuga.with(a, b).with(c)`. The new factory has its own class, hooks, settings and
     * format tokens. Each is a copy of its parent's, and a factory never changes after it is made:
     * its settings (the locale, the default time zone, the chronology) are what
     * `yuga.locale(name)`, `yuga.tz.default(zone)` and `yuga.chronology(id)` make a new factory
     * with.
     *
     * - `with(addon)` is cached by the factory and the addon: `base.with(addon) ===
     *   base.with(addon)`, and `with(a, b)` is `with(a).with(b)`. So the factory is shared by
     *   everything that asks for it, don't change its hooks (`yuga.$`) after it is made, install an
     *   addon (`defineAddon`) that sets them instead. A tuple (`[addon, config]`) or a factory
     *   makes a new one every time. Time zone data and the registered locales are shared by every
     *   factory.
     * - An addon with a config is given as a tuple, `[addon, config]`: `with([tz, { zone: "UTC" }],
     *   format)`. A bare addon has the default config. The config is checked against the addon's
     *   own type. A bare object (the old `with(addon, config)`) is a type error. A value outside
     *   the types (a bare object, a number) may throw at runtime, it isn't filtered. Tuples and
     *   bare addons mix in any number of them, and the factory's type has every addon's.
     * - An addon that throws when it's installed throws to the caller, and the factory it was called
     *   on is left as it was.
     * - A factory is an entry too, `a.with(b)`: b's addons are installed after a's, each with the
     *   config it has in b (the later one wins, as with tuples; an addon b has with no config keeps
     *   the config a has for it, as a dependency does), the same as
     *   `yuga.with(addonA).with(addonB)`. It mixes with addons and tuples: `a.with(b, [tz, { zone:
     *   "UTC" }])`. Calling a factory with a factory (`a(b)`) does the same.
     * - Installing an addon again with the same config object (`===`) returns the factory itself, a
     *   different one replaces the config in the new factory only. That includes no config:
     *   `f.with(a)` on a factory that has `a` with a config gives a child with the default config.
     * - The addons an addon needs (`requires`) are installed first, with their default config. One
     *   that's installed already is never installed again, its config stays.
     * - An instance of any factory works in the others (`isSame`, `diff`, `isYuga`), the instances a
     *   factory returns are its own, and `yuga(instance)` moves an instance into a factory.
     * - In types, what a factory returns (an instance, a duration, an interval, a rule) from one with
     *   fewer addons isn't the type of one with more: `const a: Yuga<"format"> = yuga()` is a type
     *   error. The other way, more to fewer, is fine.
     *
     * @example
     *   import { yuga as base } from "yugajs";
     *   import { format, relativeTime } from "yugajs/addons";
     *   const yuga = base.with(format, [relativeTime, { rounding: Math.floor }]);
     */
    with<const Entries extends readonly AnyWithEntry[], const Configs>(
      ...entries: Entries & {
        [K in keyof Configs]: WithEntry<Configs[K], string>;
      } & {
        [K in keyof Entries]: NoExtraKeys<Entries[K]>;
      }
    ): Factory<Ids | WithIds<Entries[number]>>;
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
   * An entry of `yuga.with`: an addon without a config, or `[addon, config]` for one with it.
   *
   * NOTE: "No config" is `undefined`, not `void`: `undefined extends void`, so a config of `void`
   * would be optional rather than refused. An addon with a required config is only accepted as a
   * tuple, and the config is checked against the type of that addon: `undefined` too, when its
   * config is more than `undefined` and accepts it (`[addon, maybeConfig]` is the default config
   * for `undefined`).
   */
  export type WithEntry<C, Added extends string = never> =
    | Factory<string>
    | Addon<undefined, Added>
    | readonly [addon: Addon<undefined, Added>]
    | readonly [
        addon: Addon<C, Added>,
        config:
          | Exclude<C, undefined>
          // NOTE: `undefined` only for a config that is more than it (an addon that takes none has
          // no config to give, `[addon, undefined]` is an error).
          | ([Exclude<C, undefined>] extends [never] ? never : Extract<C, undefined>),
      ];

  type AnyAddon = Addon<never, string>;

  /**
   * What `with` takes before each entry is checked: any addon, or a tuple of one with a config.
   *
   * NOTE: The tuple with a config names only its addon and its length: a type for the config here
   * would be what TypeScript reads a callback's parameters from, before the addon's own.
   */
  type AnyWithEntry =
    | Factory<string>
    | AnyAddon
    | readonly [addon: AnyAddon]
    | { readonly 0: AnyAddon; readonly length: 2 };

  type ConfigOf<A> = A extends { install(context: { config: infer C }): void } ? C : never;

  type KeysOf<T> = T extends T ? keyof T : never;

  /**
   * The type a key that isn't in an addon's config has to be, so the error names the key. Not
   * `never`: TypeScript then reads an array under it as `number[]` and reports a valid key's tuple
   * instead.
   */
  interface NotAConfigKey<Key> {
    readonly notAKeyOfTheAddonsConfig: Key;
  }

  /**
   * What a tuple entry's config can't have: a key its addon's config type lacks (`WithEntry` checks
   * the rest). A bare addon has no such check.
   */
  type NoExtraKeys<Entry> = Entry extends readonly [infer A, infer Given]
    ? readonly [
        addon: A,
        // NOTE: `undefined` is `WithEntry`'s to refuse, for the addons whose config doesn't take it.
        config:
          | { [Key in Exclude<keyof Given, KeysOf<ConfigOf<A>>>]: NotAConfigKey<Key> }
          | undefined,
      ]
    : Entry;

  /**
   * The ids of a factory.
   */
  type FactoryIds<F> = F extends { readonly [idsOf]?: infer M }
    ? keyof NonNullable<M> & string
    : never;

  /**
   * The ids an entry of `with` adds, of any number of entries.
   */
  type WithIds<Entry> = Entry extends Entry
    ? Entry extends Factory<string>
      ? FactoryIds<Entry>
      : (Entry extends readonly [infer A, ...infer _Config] ? A : Entry) extends {
            readonly $ids?: readonly (infer Id extends string)[];
          }
        ? Id
        : never
    : never;

  /**
   * What `yuga()` and the other readers take: `Parsable`, and a date that isn't checked yet.
   * Methods of a date (`isBefore(other)`) take `Parsable` only.
   */
  export type Readable<Ids extends string = never> = Parsable<Ids> | yuga.Yuga.Invalid;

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
   * The types list each unit in lower case (`"month"`, `"months"`, `"ms"`), Capitalized (`"Month"`)
   * and UPPER case (`"MONTH"`, `"MS"`), but at runtime a unit is read in any case (`"mONTH"`),
   * except the short `M` (month), which differs from `m` (minute). `"isoWeek"` is a week everywhere
   * (`add`, `diff`…), whose bounds start on Monday (`startOf`).
   *
   * One rule for an unknown unit (`"bogus"`), in core and every addon: a method that returns an
   * instance returns an invalid one, a number is `NaN`, a comparison is `false` and a list is
   * empty. A missing unit is the method's default (milliseconds for most).
   */
  export type Unit = Unit.Short | Unit.Long | Unit.Plural | Unit.Loose | Unit.Week;

  export namespace Unit {
    export interface Map {
      ns: "nanosecond";
      us: "microsecond";
      ms: "millisecond";
      s: "second";
      m: "minute";
      h: "hour";
      d: "day";
      w: "week";
      M: "month";
      q: "quarter";
      y: "year";
    }

    export type Short = keyof Map;

    export type Long = Map[keyof Map];

    export type Plural = `${Long}s`;

    export type Loose = Capitalize<Long | Plural> | Uppercase<Long | Plural | Short>;

    /**
     * Every spelling of the week unit (`"w"`, `"Weeks"`, `"WEEK"`, `"isoWeek"`). Core adds,
     * subtracts, diffs and bounds weeks, but reading and setting one (`get("week")`, `set("week",
     * 3)`) needs the `weeks` addon, so `Of` leaves it out unless the factory has it.
     */
    export type Week =
      | "w"
      | "week"
      | "weeks"
      | Capitalize<"week" | "weeks">
      | Uppercase<"w" | "week" | "weeks">
      | "isoWeek"
      | "isoWeeks"
      | Lowercase<"isoWeek" | "isoWeeks">
      | Capitalize<"isoWeek" | "isoWeeks">
      | Capitalize<Lowercase<"isoWeek" | "isoWeeks">>
      | Uppercase<"isoWeek" | "isoWeeks">;

    /**
     * The name of a field that is no unit of `add` or `startOf` (`"dayOfWeek"`), for `get` and
     * `set`, in any case.
     */
    export type Field<Name extends string> =
      | Name
      | Lowercase<Name>
      | Uppercase<Name>
      | Capitalize<Name>;

    /**
     * The units `get` and `set` take in a factory with the addons `Ids`: every unit, except the
     * ones only an addon reads and sets (the `Units` kind of its `AddonKinds` entry, the week for
     * `weeks`) unless the factory has that addon.
     */
    // oxlint-disable-next-line no-shadow -- the units of a factory, `yuga.Of` is its values
    export type Of<Ids extends string> =
      | Exclude<Unit, Week>
      | Field<"dayOfWeek">
      | {
          [I in Ids]: I extends keyof AddonKinds<Ids>
            ? AddonKinds<Ids>[I] extends Record<"Units", infer Units extends string>
              ? Units
              : never
            : never;
        }[Ids];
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
   *       shifts: {
   *         Factory: { shiftIds(): Ids[] };
   *       };
   *     }
   *   }
   * }
   * ```
   *
   * Declaring the entry adds no member to any type: a factory merges the entries of its own ids
   * only. An entry says which value it extends by the kind: `Yuga`, `Valid` (what a valid instance
   * narrows the methods of `Yuga` to), `Factory`, `Recurrence`, `Duration`, `Interval`, `Value`
   * (what a rule reads its `duration` as), `Options` (the options of `yuga(parsable, options)`),
   * `Locale` (fields of a locale object) and `Utils` (members merged into the type, which may use
   * `Ids` to name the factory's own types), and `Input` (a union member of what `yuga()` parses). A
   * member that needs another addon is gated on its id: `"recurrence" extends Ids ? { ... } : {}`.
   * `Units` is a union of the units only that addon lets `get` and `set` take (`Unit.Of`).
   * `Requires` is the ids of the addon and its dependencies, so an addon that depends on it names
   * only its id (`defineAddon<undefined, "mine" | "calendar">`).
   *
   * An addon that creates a kind of value of its own gives it `isValid()`, `or()` and `reason`: its
   * class implements `yuga.ValueClass`, and its invalid type extends `yuga.InvalidValue`.
   */
  // oxlint-disable-next-line typescript/no-empty-object-type
  export interface AddonKinds<Ids extends string> {}

  type UnionToIntersection<U> = (U extends U ? (value: U) => void : never) extends (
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
   * A key (`"format\nformat"`) for each member the addons `Ids` add to an instance: the id of the
   * addon and the member's name. It distributes over `Ids`, so the ids a generic union names (`Ids
   * | "format"`) are known while the type parameter stays deferred.
   */
  type MemberKeys<Ids extends string, I extends string = Ids> = I extends keyof AddonKinds<Ids>
    ? AddonKinds<Ids>[I] extends Record<"Yuga", infer Members>
      ? `${I}\n${keyof Members & string}`
      : never
    : never;

  /**
   * `never` for concrete `Ids`, deferred while they have a type parameter.
   */
  type OpenKeys<Ids extends string> = [Ids] extends [string]
    ? never
    : { [Key in MemberKeys<Ids>]: true };

  /**
   * The member of a key of `MemberKeys`, of all of them when addons share a name.
   */
  type MemberOf<Ids extends string, Key> = UnionToIntersection<
    Key extends `${infer I}\n${infer Name}`
      ? I extends keyof AddonKinds<Ids>
        ? AddonKinds<Ids>[I] extends { Yuga: { [K in Name]: infer Member } }
          ? Member
          : never
        : never
      : never
  >;

  /**
   * What `Kinds` can't give an instance while `Ids` has a type parameter, as it is deferred as a
   * whole then: the members of the ids a generic union names. The compiler finds the keys through
   * the constraint of the deferred `OpenKeys`. It's empty for concrete `Ids`, so there the members
   * stay the methods `Kinds` has, which a class can override (a mapped type's members are
   * properties).
   *
   * NOTE: Not on factories: with it the built types of `Factory` are circular.
   */
  type OpenMembers<Ids extends string> = {
    [Key in keyof OpenKeys<Ids> as Key extends `${string}\n${infer Name}` ? Name : never]: MemberOf<
      Ids,
      Key
    >;
  };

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

// NOTE: Read in development only, a production build drops it.
const oldForm =
  "yugajs: defineAddon() takes one object with `id` and `install`, not a function and a list of addons.";

/**
 * The definition `defineAddon` takes.
 */
interface AddonDefinition<TConfig, Own extends string, Required extends string> {
  /**
   * The addon's name, by which other addons ask for it in their `when`. It's one of the ids of the
   * addon's type, and no other addon of the factory may have it.
   */
  id: Own;

  /**
   * The addons this one needs. `with` installs the ones the factory lacks first, with their default
   * config, and an addon that is installed already stays as it is.
   */
  requires?: readonly Addon<never, Own | Required>[];

  /**
   * Adds the addon to a factory: methods to `Class.prototype`, functions to `yuga`, and hooks
   * through `yuga.$`. It runs once for each factory that has the addon, with that factory's own
   * class and the addon's config (`undefined` when `with` was given none).
   */
  install(
    context: yuga.Context<TConfig, Extract<Own, keyof yuga.AddonKinds<string>> | Required>
  ): void;

  /**
   * A part for each other addon this one does more with, by its id. A part runs once for each
   * factory that has both, as soon as both are installed (so before the `install` of the addons
   * after them), in whatever order they were given. A part can count on what the part of another
   * pair adds when this addon `requires` both addons of that pair, or one of them while the other
   * is the addon this part is for. Otherwise it depends on the order the addons were installed in.
   * A part under the addon's own id never runs. `config` is this addon's own, and `Class` and
   * `yuga` have the types of a factory with both.
   */
  when?: {
    [Partner in keyof yuga.AddonKinds<string>]?: (
      context: yuga.Context<
        TConfig,
        | (string extends Own ? never : Extract<Own, keyof yuga.AddonKinds<string>> | Required)
        | Partner
      >
    ) => void;
  };
}

/**
 * The calls of `defineAddon`.
 */
interface DefineAddon {
  <TConfig = undefined, Own extends string = never, Required extends string = never>(
    definition: AddonDefinition<TConfig, Own, Required>
  ): Addon<TConfig, NoInfer<Own | Required>>;
  // Only a config type given: TypeScript infers no ids then, any addons can be required and the
  // factory's type gets none of them.
  <TConfig>(definition: AddonDefinition<TConfig, string, string>): Addon<TConfig>;
}

/**
 * Makes an addon (installed with `yuga.with`) from one object: its `id`, the addons it `requires`,
 * its `install` and its parts for `when` another addon is there too. It returns the object as it
 * is, the call types it (the brand of the `Addon` type exists in types only).
 *
 * The type arguments are the config's type and the ids the factory has in `install`: the addon's
 * own and those of the addons it requires. With no config, both can be left to TypeScript. With
 * only the config's type given, it infers no ids, so a factory's type gets nothing of the addon,
 * and a part of its `when` has the types of the other addon alone.
 *
 * An addon's own members are typed by an entry of `yuga.AddonKinds` under its id, which also makes
 * the id known to the `when` of other addons. A `when` for a built-in addon needs that addon's
 * types in the program (`import type {} from "yugajs/addons/interval"` when nothing else imports
 * it).
 *
 * Instances don't expose their internals in types (the fields `$e $n $z $l $k $T`, `$v`). An addon
 * that reads them adds `import type {} from "yugajs/declarations/internal"`, which types them on
 * `yuga.Yuga` again (types only, nothing at runtime). It is a global augmentation, so an addon
 * whose published d.ts mentions internal members makes its consumers import it too.
 *
 * To wrap a method that exists (core's, or another addon's installed before this one), get it from
 * `yuga.$.previous(name)`. It returns a holder, `{ f }`: call `f` in the wrapper rather than
 * copying it when the addon is installed. It is core's method as it was before `yuga.augment`
 * (which changes the outermost method of a factory's class, the one the addon installs, once).
 *
 * ```ts
 * import { defineAddon, type yuga } from "yugajs";
 * import { diff } from "yugajs/addons/diff";
 * import "yugajs/addons/interval";
 *
 * declare module "yugajs" {
 *   export namespace yuga {
 *     export interface AddonKinds<Ids extends string> {
 *       shifts: {
 *         Factory: { shiftName(): string } & ("interval" extends Ids
 *           ? { shiftDays(from: string, to: string): number }
 *           : {});
 *       };
 *     }
 *   }
 * }
 *
 * export const shifts = defineAddon<string | undefined, "shifts" | "diff">({
 *   id: "shifts",
 *   requires: [diff],
 *   install({ config, yuga }) {
 *     yuga.shiftName = () => config ?? "day";
 *   },
 *   when: {
 *     interval({ yuga }) {
 *       yuga.shiftDays = (from, to) => yuga.interval(from, to).or(null)?.count("day") ?? 0;
 *     },
 *   },
 * });
 * ```
 */
export const defineAddon: DefineAddon = <Definition>(definition: Definition): Definition => {
  let error: TypeError | false | undefined;

  // NOTE: The old form, `defineAddon(install, dependencies)`, from JavaScript. Development only.
  try {
    // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
    if (process.env.NODE_ENV !== "production")
      error = typeof definition === "function" && new TypeError(oldForm);
  } catch {}

  if (error) throw error;

  return definition;
};

export type Addon<TConfig, Ids extends string = never> = yuga.Addon<TConfig, Ids>;

export { yuga };
