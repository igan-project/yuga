import type { Yuga, yuga } from "./index.js";

/**
 * NOTE: The purpose of these functions is to minimize the overall size of the library. They are not
 * part of the public API (not re-exported from the entry point). This module has no runtime
 * imports, so every other module can import it without a cycle.
 */

/**
 * The class of an instance, its factory's (see `yuga.with`).
 */
export const classOf = (instance: yuga.Yuga): typeof Yuga => <typeof Yuga>instance.constructor;

/**
 * The hooks of `yugajs/addons/chronology` of an instance's factory (`yuga.$.calendar`), each unset
 * until it is installed, see their declaration.
 */
export const calendarOf = (instance: yuga.Yuga): yuga.Utils["calendar"] =>
  classOf(instance).$.calendar;

/**
 * Checks if the provided value is undefined.
 */
// oxlint-disable-next-line typescript/no-restricted-types -- a type guard takes any value
export const isUndefined = (value: unknown): value is undefined => value === undefined;

/**
 * Wall-clock values in the order of the `Date` constructor's arguments, the month is 0-indexed.
 *
 * NOTE: `yuga.$.wall` maps each unit to its index in this tuple.
 */
export type Wall = [
  year: number,
  month: number,
  date: number,
  hour: number,
  minute: number,
  second: number,
  millisecond: number,
];

/**
 * The index of each unit in `Wall` (and in the fields cache, see `fieldsAt`), exposed as
 * `yuga.$.wall`.
 */
export const wallIndex = { y: 0, M: 1, D: 2, h: 3, m: 4, s: 5, ms: 6 } as const;

/**
 * An instance whose fields can be written, including the unit fields of a calendar (see
 * `fieldsOf`).
 */
export type Writable = yuga.Mutable & {
  $c: number[] | undefined;
  $h: Cache;
};

/**
 * Checks if a value is an instance, by the marker on the prototype (see `yuga.isYuga`).
 */
// oxlint-disable-next-line typescript/no-restricted-types -- a type guard takes any value
export const isYuga = (that: unknown): that is yuga.Yuga => {
  return (
    !!that && typeof that === "object" && ("$isYugaClass" satisfies yuga.Fields.Marker) in that
  );
};

/**
 * A `Date` of this realm or another (`vm`, an iframe, jsdom), or one made before a mock replaced
 * the global `Date`.
 */
export const isDate = (value: yuga.Parsable): value is Date =>
  typeof value === "object" &&
  value !== null &&
  (value instanceof Date || Object.prototype.toString.call(value) === "[object Date]");

/**
 * The time of a `Date`, `NaN` when its `getTime` can't give one (an object that only looks like a
 * `Date`).
 */
export const timeOf = (date: Date): number => {
  try {
    return +date.getTime();
  } catch {
    return NaN;
  }
};

/**
 * Every short unit and its long name, used to generate `shortUnits`.
 */
const longUnits: yuga.Unit.Map = {
  ns: "nanosecond",
  us: "microsecond",
  ms: "millisecond",
  s: "second",
  m: "minute",
  h: "hour",
  d: "day",
  w: "week",
  D: "date",
  M: "month",
  q: "quarter",
  y: "year",
};

/**
 * The unit spellings: every known one, then the mixed-case ones `shortUnit` caches at runtime. The
 * prototype is `null` so names such as "constructor" are unknown units.
 */
export const spellings: Record<string, yuga.Unit.Short> = Object.create(null);

for (const [unit, name] of <[yuga.Unit.Short, yuga.Unit.Long][]>Object.entries(longUnits)) {
  spellings[unit] = spellings[name] = spellings[`${name}s`] = unit;
}

/**
 * Whether a unit that `shortUnit` reads as a week is an ISO week (`"isoWeek"`), whose bounds start
 * on Monday rather than on the locale's `weekStart`.
 */
export const isoWeek = (uglyUnit: string | undefined): boolean => /^iso/i.test(uglyUnit!);

/**
 * Every known unit spelling and its short unit, read through `shortUnit` (`yuga.$.unit`).
 *
 * NOTE: perf, a copy: filled one key at a time, `spellings` is a hash table in V8 (dictionary
 * mode), its copy has fast properties and a known unit is a plain field load (`get("hour")` is as
 * fast as a getter). It is never written to, a new key would turn it back.
 */
export const shortUnits: Record<string, yuga.Unit.Short> = Object.setPrototypeOf(
  { ...spellings },
  null
);

let cached = 0;

/**
 * Normalizes any unit into its short variation, case-insensitively like Day.js's `prettyUnit`.
 *
 * NOTE: `D` (date) and `M` (month) are exact matches, `d` and `m` are what their lowercase resolves
 * to. Unknown and missing units return `null` (it is `yuga.$.unit`). `"isoWeek"` is a week (`"w"`),
 * see `isoWeek`.
 *
 * NOTE: perf, small enough to inline: the spellings read before (any casing) are one load, the
 * others go through `slowUnit`.
 */
export const shortUnit = (uglyUnit: string | undefined): yuga.Unit.Short | null => {
  // NOTE: perf, statements: as one expression it is 10% slower where it is inlined. A missing
  // unit is in neither table, `slowUnit` gives it `null`.
  const unit = shortUnits[uglyUnit!] ?? spellings[uglyUnit!];

  return unit !== undefined ? unit : slowUnit(uglyUnit);
};

/**
 * `shortUnit` of a unit that isn't one of the spellings read before. Anything that isn't a string
 * is none.
 *
 * NOTE: perf, `toLowerCase` allocates, the known mixed-case spellings (`Hour`, `DAYS`) are cached
 * in `spellings` once. Units can be user input, so unknown ones are never cached and the memo is
 * capped.
 */
const slowUnit = (uglyUnit: string | undefined): yuga.Unit.Short | null => {
  if (!uglyUnit) return null;

  const lower = uglyUnit.toLowerCase();
  // NOTE: An ISO week is a week: the same length, its bounds start on Monday (see `isoWeek`).
  // perf, not in `shortUnits`: more keys there make every lookup slower.
  const unit = shortUnits[lower] ?? (lower === "isoweek" || lower === "isoweeks" ? "w" : undefined);

  if (unit && cached < 64) {
    spellings[uglyUnit] = unit;
    cached++;
  }

  return unit ?? null;
};

/**
 * Milliseconds in each unit of a fixed length: the units `add` and `startOf` treat as absolute time
 * (shorter than a day) and the units `diff` measures in elapsed time.
 */
export const lengths: Partial<Record<yuga.Unit.Short, number>> = {
  ms: 1,
  s: 1e3,
  m: 6e4,
  h: 36e5,
  d: 864e5,
  w: 6048e5,
};

/**
 * Validated time zones and their canonical ids (`"asia/tokyo"` is `"Asia/Tokyo"`), at most 1000.
 */
export const zoneIds: Map<string, string> = new Map();

/**
 * The ids Temporal keeps as written (case-normalized) that are UTC (`"Etc/GMT+0"`, `"GMT0"`,
 * `"+00:00"`).
 */
export const utcNames: RegExp = /^(Etc\/)?(UTC|UCT|Zulu|Universal|Greenwich|GMT[+-]?0?)$|^\+00:00$/;

/**
 * The canonical id of a time zone (an IANA name or an offset such as `"+05:30"`), `"UTC"` for the
 * names of UTC (`"Etc/UTC"`, `"Etc/GMT"`, `"+00:00"`). `""` when the time zone is unknown, where
 * `Temporal` and `Intl` throw: callers make an invalid instance of it.
 *
 * NOTE: Only known time zones are cached. Known ones can be user input too, in any casing
 * (`"aSiA/tOkYo"`): when the cache is full every id is dropped (the same as core's templates).
 */
export const zoneIdOf = (timeZone: string): string => zoneIds.get(timeZone) ?? newZoneId(timeZone);

/**
 * `zoneIdOf` of a time zone that isn't cached.
 *
 * NOTE: perf, apart so `zoneIdOf` stays small enough to inline.
 */
const newZoneId = (timeZone: string): string => {
  // NOTE: Read outside the `try`: without `Temporal` this throws, rather than every time zone
  // reading as unknown.
  const { ZonedDateTime } = Temporal;
  let id: string;

  try {
    id = new ZonedDateTime(0n, timeZone).timeZoneId;
  } catch {
    return "";
  }
  if (zoneIds.size > 999) zoneIds.clear();
  // NOTE: The names of UTC are all "UTC", so `isUTC` and the `Z` default format apply to them.
  zoneIds.set(timeZone, (id = utcNames.test(id) ? "UTC" : id));

  return id;
};

/**
 * A number, bigint, string or object as a number (`1n` is 1, `"5"` is 5, an object without a number
 * is `NaN`), the same as `add`.
 *
 * NOTE: perf, numbers return at once.
 */
export const toNumber = (value: number | bigint | string | object | null | undefined): number =>
  typeof value === "number" ? value : Number(value);

/**
 * Clips epoch milliseconds the same as `Date` does: fractions are truncated and values outside of
 * ±8.64e15 are `NaN` (invalid).
 */
export const timeClip = (epoch: number): number =>
  Math.abs(epoch) <= 8.64e15 ? Math.trunc(epoch) + 0 : NaN;

/**
 * The system's time zone, read once on first use (perf, it takes 150 ns): a change of `TZ` at
 * runtime isn't followed, set it before the process starts or use `.tz(zone)`.
 *
 * `systemZone` is the key the offsets are read by (`offsetWindowOf`): the id of a time zone
 * `Temporal` knows and agrees with `Date` on, or `""` for one it doesn't (`Etc/Unknown`, a fixed
 * `TZ` such as `EST5` that `Temporal` reads as UTC): the offsets and wall clocks then come from
 * `Date`, right in every epoch. What only builds a `Temporal` value (`systemZoneId`) then gets the
 * fixed offset `Date` has at the epoch (`"+05:30"`, to the minute), right in every epoch too.
 *
 * NOTE: Known gaps of `""`: in the repeated hour of a fall back, `endOf` of an hour, minute or
 * second ends one unit late (`startOf` is right), and precise-diff and the recurrence, shift and
 * interval addons are exact only when both instants share an offset.
 */
let systemZone: string | undefined;

const systemKey = (): string => (systemZone ??= readSystemZone());

/**
 * Whether the system's time zone is read from `Date` (see `systemZone`).
 */
export const isDateBacked = (): boolean => !systemKey();

/**
 * The id of the system's time zone for `Temporal`: the time zone itself, or the offset `Date` has
 * at `epoch` (valid, now when missing) as a fixed time zone for a system time zone `Temporal`
 * doesn't have (see `systemZone`).
 */
export const systemZoneId = (epoch?: number): string => {
  if (systemKey()) return systemZone!;

  const minutes = Math.round(offsetWindowOf(epoch ?? Date.now(), "")[2] / 6e4) || 0;

  return zoneIdOf(
    `${minutes < 0 ? "-" : "+"}${String(Math.trunc(Math.abs(minutes) / 60)).padStart(2, "0")}:${String(Math.abs(minutes) % 60).padStart(2, "0")}`
  );
};

const readSystemZone = (): string => {
  const id = zoneIdOf(Temporal.Now.timeZoneId());
  const agrees = (epoch: number) =>
    Math.round(-new Date(epoch).getTimezoneOffset() * 6e4) === offsetWindowOf(epoch, id)[2];

  return id && agrees(1.7672e12) && agrees(1.7829e12) ? id : "";
};

/**
 * Builds the zoned date time of valid epoch milliseconds. An `undefined` time zone is the system's
 * (`systemZoneId`, at the epoch).
 *
 * NOTE: This is the only place instances build a `Temporal.ZonedDateTime`, see `Yuga#$T`.
 */
export const fromEpoch = (
  epoch: number,
  timeZone: string | undefined,
  nanoseconds?: number
): Temporal.ZonedDateTime =>
  // NOTE: An instance of an older copy of the library has none.
  new Temporal.ZonedDateTime(
    BigInt(epoch) * 1_000_000n + BigInt(nanoseconds || 0),
    timeZone ?? systemZoneId(epoch)
  );

/**
 * The 400 years (146,097 days, a whole number of weeks) after which the calendar repeats itself, in
 * milliseconds. Moving by it gets around the ends of `Date`'s range and its reading of years 0-99.
 */
const cycle = 12_622_780_800_000;

/**
 * The unit fields `fieldsAt` gives, as a tuple: the wall clock (`Wall`) and the day of the week.
 */
type Fields = [...Wall, d: number];

type OffsetWindow = [start: number, end: number, offset: number];

/**
 * The offsets a time zone had and the epochs they apply to (between two transitions), by the bucket
 * of 2^31 ms (about 25 days) of the epochs they were looked up for. A bucket with a transition has
 * a window on each side. `last` is the window of the last lookup in the time zone.
 */
type ZoneWindows = { last: OffsetWindow; buckets: Map<number, OffsetWindow[]> };

const offsetWindows = new Map<string, ZoneWindows>();

/**
 * The time zone of the last lookup and its windows, most lookups are in the same time zone.
 */
let lastZone: string | undefined;
let lastWindows: ZoneWindows;

/**
 * The offset of `Date` (the system's time zone) at valid epoch milliseconds, in milliseconds.
 *
 * NOTE: `Date`'s getters and constructor use the exact offset (seconds before 1883), where
 * `getTimezoneOffset` has whole minutes: the wall clock as UTC, less the epoch. `setUTCFullYear`
 * reads the years 0 to 99 as they are. The edges of the range have no wall clock.
 */
const dateOffsetAt = (at: number): number => {
  const date = new Date(at);
  const wall = new Date(0);

  wall.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());

  const offset =
    wall.setUTCHours(
      date.getHours(),
      date.getMinutes(),
      date.getSeconds(),
      date.getMilliseconds()
    ) - at;

  return offset === offset ? offset : Math.round(-date.getTimezoneOffset() * 6e4);
};

/**
 * The UTC offset in milliseconds of valid epoch milliseconds in a time zone (not the system's),
 * along with the range of epochs `[start, end)` that share it.
 *
 * NOTE: Up to 4096 buckets (about 280 years) are cached per time zone, so most lookups skip
 * Temporal however far apart the epochs of an application are.
 *
 * NOTE: perf, most lookups are in the last window of their time zone, which each time zone keeps:
 * an application that reads several time zones in turn pays one `Map` lookup for the time zone, and
 * nothing for the last one again.
 */
export const offsetWindowOf = (epoch: number, timeZone: string): OffsetWindow => {
  if (timeZone !== lastZone) {
    // NOTE: A window no epoch is in, until the first lookup. A time zone is kept after its first
    // lookup succeeds (an invalid one throws before), so invalid ones don't grow the cache.
    lastWindows = offsetWindows.get(timeZone) ?? {
      last: [0, 0, 0],
      buckets: new Map(),
    };
    lastZone = timeZone;
  }

  const { last, buckets } = lastWindows;

  if (epoch >= last[0] && epoch < last[1]) return last;

  const bucket = Math.floor(epoch / 2 ** 31);
  let windows = buckets.get(bucket);
  let window: OffsetWindow | undefined;
  let index = 0;

  // NOTE: perf, a plain loop (`find` creates a closure a call). It ends on the window of the epoch,
  // or on `undefined` after the last one.
  do window = windows?.[index++];
  while (window && (epoch < window[0] || epoch >= window[1]));

  if (!window) {
    // NOTE: The system's time zone when `Temporal` doesn't have it (see `systemZone`): `Date`'s
    // offset. The window is the day either side of the epoch when `Date` has the same offset at both
    // ends (no transition in it, and none of the offset's own seconds changing, see
    // `wallBoundsOf`), and the epoch alone otherwise. Not cached.
    if (!timeZone) {
      const offset = dateOffsetAt(epoch);

      return dateOffsetAt(epoch - 864e5) === offset && dateOffsetAt(epoch + 864e5) === offset
        ? [epoch - 864e5, epoch + 864e5, offset]
        : [epoch, epoch + 1, offset];
    }

    // NOTE: The previous transition is strictly before, a nanosecond later it includes a transition
    // at the epoch itself and nothing else changes (transitions are whole seconds).
    const zoned = new Temporal.ZonedDateTime(
      BigInt(epoch) * 1_000_000n + BigInt(epoch < 8.64e15),
      timeZone
    );

    if (!windows) {
      if (!buckets.size) offsetWindows.set(timeZone, lastWindows);
      if (buckets.size > 4095) buckets.clear();
      buckets.set(bucket, (windows = []));
    }
    windows.push(
      (window = [
        zoned.getTimeZoneTransition("previous")?.epochMilliseconds ?? -Infinity,
        zoned.getTimeZoneTransition("next")?.epochMilliseconds ?? Infinity,
        zoned.offsetNanoseconds / 1e6,
      ])
    );
  }

  return (lastWindows.last = window);
};

/**
 * Forgets the cached id of the system's time zone, for tests that set `TZ` for the length of a test
 * (see `useSystemZone`).
 */
export const forgetSystemZone = (): void => {
  systemZone = undefined;
};

/**
 * The offset window (see `offsetWindowOf`) of a valid instance in the system's time zone.
 */
export const systemWindowOf = (instance: yuga.Yuga): OffsetWindow =>
  offsetWindowOf(instance.$e, systemKey());

/**
 * The wall clock of an instance with its ISO date: in another calendar, the indexes 10 to 12 of the
 * fields rather than the calendar's date (see `wallOf`).
 */
export const isoWallOf = (instance: yuga.Yuga): Wall => {
  const c = fieldsOf(instance);
  const at = c.length > 10 ? 10 : 0;

  return [c[at]!, c[at + 1]!, c[at + 2]!, c[3]!, c[4]!, c[5]!, c[6]!];
};

/**
 * The offset of an instance in milliseconds: its wall clock (with the ISO date) as UTC less its
 * epoch.
 */
const offsetOf = (instance: yuga.Yuga): number =>
  fromWall(isoWallOf(instance), "UTC") - instance.$e;

/**
 * Whether epochs `from` and `to` (valid, from the instance's arithmetic) are in the offset window
 * of an instance, so the wall clock moved by the same amount as the epoch and no wall-clock value
 * is skipped. `margin` keeps `from` that far from the start of the window, a wall clock repeated by
 * a fall back (at most a day) has its earlier epoch outside of it.
 *
 * NOTE: perf, the arithmetic of `set`, `startOf` and `add` skips `Date` and the wall array. The
 * ends of `Date`'s range are left to `fromWall`.
 */
export const sameWindow = (
  instance: yuga.Yuga,
  from: number,
  to: number,
  margin: number
): boolean => {
  if (!(Math.abs(from) < 8.63e15 && Math.abs(to) < 8.63e15)) return false;

  const { $z } = instance;
  const window =
    $z === "UTC"
      ? utcWindow
      : isUndefined($z)
        ? systemWindowOf(instance)
        : offsetWindowOf(instance.$e, $z);

  return from - margin >= window[0] && to < window[1];
};

/**
 * The epoch of a wall clock read as UTC (`epoch`) close to a transition of a time zone, from the
 * offset window of `epoch` and its neighbors, `undefined` for two transitions within a day of it.
 *
 * NOTE: Offsets are less than a day, every epoch of the wall clock is within a day of it (the same
 * bounds as Temporal's disambiguation). With one transition there, the offset before it gives the
 * earlier epoch when it's valid (the only one, or the first of a repeated time) and moves a skipped
 * time forward by the gap, the offset after it gives the only epoch otherwise. A repeated time
 * keeps the offset after the transition when the instance has it (see `fromWall`).
 *
 * NOTE: perf, two offset lookups (cached) rather than Temporal, which took about 7 times as long.
 * It's a function of its own: written in `fromWall`, setting a month in a time zone away from any
 * transition was a third slower.
 */
const acrossTransition = (
  epoch: number,
  timeZone: string,
  window: OffsetWindow,
  prefer: yuga.Yuga | undefined
): number | undefined => {
  const before = epoch - 864e5 < window[0] ? offsetWindowOf(window[0] - 1, timeZone) : window;
  const after = epoch + 864e5 < window[1] ? window : offsetWindowOf(window[1], timeZone);
  const earlier = epoch - before[2];
  const later = epoch - after[2];

  // NOTE: The windows are the same or next to each other, and cover a day on either side.
  if (epoch - 864e5 >= before[0] && epoch + 864e5 < after[1] && before[1] >= after[0])
    return timeClip(
      earlier < before[1]
        ? later >= after[0] && prefer && offsetOf(prefer) === after[2]
          ? later
          : earlier
        : later < after[0]
          ? earlier
          : later
    );

  return undefined;
};

/**
 * The epoch of a wall clock read as UTC (`epoch`) at the offset of `prefer`, `undefined` when
 * there's no such instance or the time zone doesn't have that offset then.
 */
const keepOffset = (
  epoch: number,
  timeZone: string,
  prefer: yuga.Yuga | undefined
): number | undefined => {
  if (prefer) {
    const offset = offsetOf(prefer);
    const preferred = timeClip(epoch - offset);

    if (preferred === preferred && offsetWindowOf(preferred, timeZone)[2] === offset)
      return preferred;
  }

  return undefined;
};

/**
 * Converts wall-clock values in a time zone into epoch milliseconds, `NaN` when invalid. An
 * `undefined` time zone is the system's.
 *
 * Out of range values overflow into the next unit the same as the `Date` constructor (e.g. `[2024,
 * 0, 32]` is February 1st), times the time zone skips move forward and repeated times use the
 * earlier offset (the same as `Date`, and Temporal's `"compatible"` disambiguation).
 *
 * NOTE: Only time zones other than the system's and UTC build a Temporal value, and only for two
 * transitions within a day of the wall clock (see `offsetWindowOf` and `acrossTransition`).
 *
 * @param prefer - An instance whose offset is kept when the time zone has it for the wall clock,
 *   Temporal's `offset: "prefer"` (the minute 0 of the second 01:30 of a DST fall back is the
 *   second 01:00).
 */
export const fromWall = (wall: Wall, timeZone: string | undefined, prefer?: yuga.Yuga): number => {
  const [year, month, date, hour, minute, second, millisecond] = wall;
  // NOTE: `Date.UTC` reads years 0-99 as 1900-1999, those take a detour.
  const short = year > -1 && year < 100;

  const epoch =
    Date.UTC(
      short ? Math.trunc(year) + 400 : year,
      month,
      date,
      hour,
      minute,
      second,
      millisecond
    ) - (short ? cycle : 0);

  if (epoch !== epoch) {
    // NOTE: A wall clock past the ends of `Date`'s range (±8.64e15) can be in it once the offset is
    // applied, it moves by a cycle toward the epoch and back (the calendar and the time zone's rules
    // repeat). `NaN` when the moved wall clock is out of range too (or not a number).
    const cycles = year > 0 ? 1 : -1;
    const moved: Wall = [year - cycles * 400, month, date, hour, minute, second, millisecond];

    return Number.isNaN(Date.UTC(...moved))
      ? NaN
      : timeClip(fromWall(moved, timeZone) + cycles * cycle);
  }

  // NOTE: The system's time zone is a named one, with its id read once (see `systemZone`).
  const zone = timeZone ?? systemKey();

  if (zone === "UTC") return epoch;

  // NOTE: Without a named time zone `Date` reads the wall clock (short years take the same detour),
  // a repeated one keeps the offset of `prefer` when `Date` has it.
  if (!zone)
    return (
      keepOffset(epoch, zone, prefer) ??
      new Date(
        short ? Math.trunc(year) + 400 : year,
        month,
        date,
        hour,
        minute,
        second,
        millisecond
      ).getTime() - (short ? cycle : 0)
    );

  // NOTE: Two days away from any transition (more than any offset) the wall clock has one epoch.
  const window = offsetWindowOf(epoch, zone);

  if (epoch - 1.728e8 >= window[0] && epoch + 1.728e8 < window[1])
    return timeClip(epoch - window[2]);

  const resolved = acrossTransition(epoch, zone, window, prefer);

  if (!isUndefined(resolved)) return resolved;

  const preferred = keepOffset(epoch, zone, prefer);

  if (!isUndefined(preferred)) return preferred;

  try {
    // NOTE: The UTC fields of the epoch are the wall clock (`Date` is faster than a UTC Temporal).
    const [y, M, D, h, m, s, ms] = <Fields>fieldsAt(epoch, "UTC");

    return new Temporal.PlainDateTime(y, M + 1, D, h, m, s, ms).toZonedDateTime(zone)
      .epochMilliseconds;
  } catch {
    // NOTE: The edges of the range can be out of it once the offset is applied.
    return NaN;
  }
};

/**
 * `fromWall` of an instance's wall clock (`wallOf`, in the instance's calendar), in a time zone.
 */
export const wallEpoch = (
  instance: yuga.Yuga,
  wall: Wall,
  zone: string | undefined,
  prefer?: yuga.Yuga
): number =>
  calendarOf(instance).fromWall?.(instance, wall, zone, prefer) ?? fromWall(wall, zone, prefer);

/**
 * 1 in a leap year, 0 in a common one, for a whole year (any year, 0-99 and negative ones
 * included).
 *
 * NOTE: perf, integer arithmetic. It is meant for whole years, as `daysInMonth` calls it: a
 * fraction is truncated (`leapDay(2024.5)` is 1).
 */
export const leapDay = (year: number): number =>
  +(!(year & 3) && (year % 100 !== 0 || year % 400 === 0));

/**
 * The number of days in a (0-indexed, overflowing) month, `NaN` when the month isn't finite (the
 * year is assumed to be a whole one).
 */
export const daysInMonth = (year: number, month: number): number => {
  const index = month - Math.floor(month / 12) * 12;

  // NOTE: Months alternate between 31 and 30 days, restarting in August.
  return index === 1 ? 28 + leapDay(year + (month - index) / 12) : 31 - ((index % 7) % 2);
};

/**
 * Whether an instance is in another calendar than the ISO one: its fields were built when it was
 * created and have the ISO date after the calendar's at indexes 10 to 12 (see `yuga.$.calendar`).
 */
export const hasCalendar = (instance: yuga.Yuga): boolean =>
  // NOTE: `undefined > 10` is false, no fields yet are ISO's.
  <number>(<Writable>instance).$c?.length > 10;

/**
 * An integer from `min` to `max`, otherwise `fallback`. `>>> 0` is the value only for integers from
 * 0 up (a string, a fraction, `NaN` and negative numbers aren't).
 */
export const inRange = (
  value: number | undefined,
  min: number,
  max: number,
  fallback: number
): number => (<number>value >>> 0 === value && value >= min && value <= max ? value : fallback);

/**
 * The first day of a locale's week (0 is Sunday), `0` unless its `weekStart` is an integer from 0
 * to 6 (`9`, `-1`, `1.5`, `NaN` and `"1"` are the default, rather than weeks that start nowhere).
 */
export const weekStartOf = ({ weekStart }: yuga.Locale): number => inRange(weekStart, 0, 6, 0);

/**
 * The fields cache of every invalid instance (see `fieldsAt`), shared: nothing writes to it (its
 * offset is already there, see `Yuga#utcOffset`, and other calendars only extend valid caches).
 *
 * NOTE: perf, not an array of doubles. Once a getter has read an array of `NaN`, V8 turns the
 * small-integer caches it reads into doubles in place, and every `%` on a field becomes a call into
 * C (`week()` goes from 5 to 14 ns). The last value, near a transition (see `boundsOf`), is `false`
 * rather than `0`: V8 then keeps the array as plain values, and moves the caches it meets to plain
 * values too, which still hold small integers.
 *
 * NOTE: It is typed `number[]`, the type of every fields cache, though its last value is `false`:
 * that slot is only ever read as a number (a falsy one) or replaced, and a type with the boolean
 * would need a cast at each of the readers.
 */
const mixedFields: (number | false)[] = [NaN, NaN, NaN, NaN, NaN, NaN, NaN, NaN, NaN, false];
const invalidFields = <number[]>mixedFields;

/**
 * The unit fields of epoch milliseconds in a time zone (`undefined` is the system's), in the order
 * year, month, date, hour, minute, second, millisecond (the wall clock, see `Wall`) and day of the
 * week (`y M D h m s ms d`), followed by the UTC offset in seconds (east of UTC) in time zones (see
 * `Yuga#utcOffset`). Every value is `NaN` when invalid.
 *
 * NOTE: Every time zone adds its offset (cached between transitions) without building a `Date` or a
 * `Temporal` value.
 */
export const fieldsAt = (epoch: number, timeZone: string | undefined): number[] => {
  if (epoch !== epoch) return invalidFields;

  // NOTE: Every field is a 32-bit integer (`| 0`) so the cache stays an array of small integers.
  // NOTE: Shifted by the offset, the UTC fields are the wall clock.
  const [start, end, offset] =
    timeZone === "UTC" ? utcWindow : offsetWindowOf(epoch, timeZone ?? systemKey());
  const shifted = epoch + offset;
  // NOTE: perf, plain arithmetic is faster than a `Date` and its eight getters, and it has no
  // range to leave (shifting passes ±8.64e15 near the ends). Divisions rather than `%`, which is
  // slow on doubles.
  const days = Math.floor(shifted / 864e5);
  const time = shifted - days * 864e5;
  const minutes = ~~(time / 6e4);
  const seconds = ~~(time / 1e3);
  const hours = ~~(time / 36e5);
  // NOTE: perf, `~~` for the values that are never negative: V8 then works on 32-bit integers
  // rather than doubles. The days, the era and the week are negative before their epochs, so
  // they are floored.
  // NOTE: The days since March 1st of year 0, in 400-year eras (146,097 days) whose years start in
  // March, so the leap day is the last of the year and months follow `⌊(153 × month + 2) / 5⌋`.
  const sinceMarch = days + 719468;
  const era = Math.floor(sinceMarch / 146097);
  const dayOfEra = sinceMarch - era * 146097;
  const yearOfEra = ~~(
    (dayOfEra - ~~(dayOfEra / 1460) + ~~(dayOfEra / 36524) - ~~(dayOfEra / 146096)) /
    365
  );
  const dayOfYear = dayOfEra - 365 * yearOfEra - ~~(yearOfEra / 4) + ~~(yearOfEra / 100);
  const marchMonth = ~~((5 * dayOfYear + 2) / 153);
  const month = marchMonth < 10 ? marchMonth + 2 : marchMonth - 10;

  return [
    (yearOfEra + era * 400 + +(month < 2)) | 0,
    month | 0,
    (dayOfYear - ~~((153 * marchMonth + 2) / 5) + 1) | 0,
    hours | 0,
    (minutes - hours * 60) | 0,
    (seconds - minutes * 60) | 0,
    (time - seconds * 1e3) | 0,
    // NOTE: The Unix Epoch was a Thursday.
    (days + 4 - Math.floor((days + 4) / 7) * 7) | 0,
    (offset / 1e3) | 0,
    // NOTE: Within an hour of a transition units shorter than a day may not be absolute time (see
    // `boundsOf`).
    +(epoch - start < 36e5 || end - epoch <= 36e5),
  ];
};

const utcWindow: OffsetWindow = [-Infinity, Infinity, 0];

/**
 * The cache of an instance, its `$h`: the unit fields (see `fieldsAt`), built on the first read.
 *
 * NOTE: An object with a private field, not a property of the instance: it can be written when the
 * instance is frozen, and it has no properties, so a read doesn't make an instance unequal (deep
 * equality) to one that wasn't read. A `Proxy` of it (Vue) has no private fields, so it computes on
 * every read. A calendar's fields are the instance's `$c`, a property: they are built with the
 * instance, so equal instances have the same ones. Private fields of the instance itself would be
 * slow: every factory has its own class, more than V8 caches.
 */
export class Cache {
  #c: number[] | undefined;

  // NOTE: perf, every unit getter runs this: only the read of computed fields is in it, small
  // enough for the engine to inline where an instance is read many times (`startOf`).
  static fields(instance: yuga.Yuga): number[] {
    const cache = (<Writable>instance).$h;

    return (cache !== undefined && #c in cache ? cache.#c : undefined) ?? Cache.fill(instance);
  }

  // NOTE: A `Proxy` of the cache (Vue) has no private fields, and an instance of an older copy of
  // the library no cache: the fields are computed and not kept.
  private static fill(instance: yuga.Yuga): number[] {
    const cache = (<Writable>instance).$h;
    const fields = fieldsAt(instance.$e, instance.$z);

    if (#c in (cache || {})) cache.#c = fields;

    return fields;
  }
}

/**
 * The instance of the last zoned date time built by `zonedOf`, and that value.
 */
let lastInstance: yuga.Yuga | undefined;
let lastZoned: Temporal.ZonedDateTime;

/**
 * The `Temporal.ZonedDateTime` of an instance, `null` when invalid (see `Yuga#$T`).
 *
 * NOTE: perf, instances don't keep it (building them is faster without): only the last one is, for
 * code that reads one instance several times (a calendar's fields). Kept by instance, so a copy, a
 * `Proxy` or a frozen instance can't get another's.
 */
export const zonedDateTimeOf = (instance: yuga.Yuga): Temporal.ZonedDateTime | null => {
  // NOTE: `yugajs/addons/custom-chronology` makes a parsed instance invalid.
  if (instance.$e !== instance.$e) return null;

  if (instance !== lastInstance) {
    lastZoned = fromEpoch(instance.$e, instance.$z, instance.$n);
    lastInstance = instance;
  }

  return lastZoned;
};

/**
 * The unit fields of an instance and its offset (see `fieldsAt`), all of them computed together on
 * the first read of any (the cascade).
 */
export const fieldsOf = (instance: yuga.Yuga): number[] =>
  (<Writable>instance).$c ?? Cache.fields(instance);

/**
 * The wall-clock values of an instance.
 */
export const wallOf = (instance: yuga.Yuga): Wall => {
  // NOTE: perf, reads the fields cache rather than going through seven accessors, and copies it
  // into an array literal (faster than `slice`).
  const c = fieldsOf(instance);

  return [c[0]!, c[1]!, c[2]!, c[3]!, c[4]!, c[5]!, c[6]!];
};

/**
 * The minutes east of UTC of an offset (`"+05:30"`, `"-0800"`, `"+05"` or `"Z"`).
 */
export const offsetMinutes = (text: string): number =>
  (text[0] === "-" ? -1 : 1) * (+text.slice(1, 3) * 60 + +text.slice(3).slice(-2));

/**
 * The epoch of a string read by the regexes of core and `yugajs/addons/lenient-parse`, groups:
 * year, month, date, hour, minute, second, fraction and offset. The offset is recorded as written
 * in `utils.offset` (see `yuga.$.offset`).
 */
export const wallOfMatch = (
  match: RegExpExecArray,
  timeZone: string | undefined,
  utils: { offset?: string }
): number =>
  fromWall(
    [
      +match[1]!,
      +(match[2] ?? 1) - 1,
      +(match[3] || 1),
      ~~match[4]!,
      // NOTE: The offset moves the wall clock, so an instant in range is read even when its wall
      // clock isn't (`+275760-09-13T01:00:00+01:00`).
      ~~match[5]! - (match[8] ? offsetMinutes((utils.offset = match[8])) : 0),
      // NOTE: A leap second (`:60`) is `:59`, the same as Temporal.
      ~~match[6]! - +(match[6] === "60"),
      // NOTE: A fraction of a second with or without an offset ("5" is 500ms), past 3 digits
      // truncated. Day.js reads "5" without an offset as 5ms.
      match[7] ? +(match[7] + "00").slice(0, 3) : 0,
    ],
    match[8] ? "UTC" : timeZone
  );

/**
 * The nanoseconds past the milliseconds (0 to 999,999) of a parsable core reads: an instance's, a
 * `Temporal.ZonedDateTime`'s or `Instant`'s, or the digits 4 to 9 of the fraction of the time of a
 * date and time string. 0 for anything else, and for a string read by a format.
 */
export const nanosOf = (parsable: yuga.Parsable, format?: yuga.Config["format"]): number => {
  if (typeof parsable === "string") {
    // NOTE: Only the time after the date the string starts with (extended or basic), which the parser
    // reads: not one in a comment (RFC 2822), nor in text read by `Date`.
    // NOTE: perf, a `YYYY-MM-DD` string with 4 digits of a fraction is at least 24 characters, the
    // shortest of the others (`2024136T102030.1234`) 19.
    const fraction =
      parsable.length > 18 &&
      (parsable.length > 23 || parsable.charCodeAt(7) !== 45) &&
      !format &&
      /^(?:[+-]\d\d)?\d{4}[-/\dw]*[t\s]+\d\d:?\d\d:?\d\d[.,]\d{3}(\d{1,6})/i.exec(parsable);

    return fraction ? +fraction[1]!.padEnd(6, "0") : 0;
  }

  if (typeof parsable !== "object" || parsable === null) return 0;
  if (isYuga(parsable)) return parsable.$n || 0;

  if (parsable instanceof Temporal.ZonedDateTime || parsable instanceof Temporal.Instant) {
    // NOTE: `epochMilliseconds` is floored, the rest is positive before 1970 too.
    const rest = Number(parsable.epochNanoseconds % 1_000_000n);

    return rest < 0 ? rest + 1e6 : rest;
  }

  return 0;
};

/**
 * The string of a `String` object (`new String("2024-05-15")`), `null` for anything else. A brand
 * check that no override of `valueOf`, `toString` or `Symbol.toStringTag` can fool or make throw.
 */
// oxlint-disable-next-line typescript/no-restricted-types -- a brand check takes any value
export const stringObjectValue = (value: unknown): string | null => {
  if (typeof value !== "object" || value === null) return null;
  try {
    // NOTE: perf, a throw costs ~3 µs and almost every object (an instance, a `Date`, a Temporal
    // value) isn't a `String`. Every `String` object has its own `length` and is never an array,
    // what lacks one is left out before `valueOf` can throw for it.
    if (!Object.hasOwn(value, "length") || Array.isArray(value)) return null;

    // NOTE: `never`, the brand check is the point: `valueOf` throws for what isn't a `String`.
    return String.prototype.valueOf.call(<never>value);
  } catch {
    return null;
  }
};
