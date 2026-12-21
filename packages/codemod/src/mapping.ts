/**
 * Where every official Day.js plugin goes in yugajs.
 *
 * Built from `src/addons`, `tests/types/dayjs-core-plugins.test-d.ts` and the docs ("Migrate from
 * Day.js" and "Day.js parity"). The key is the file name under `dayjs/plugin/`.
 */
export type Mapping =
  /**
   * Part of yuga's core: no import, no `with`.
   */
  | { kind: "core" }
  /**
   * `base.with(name)`, imported from `yugajs/addons`.
   */
  | { kind: "addon"; path: string; name: string }
  /**
   * No equivalent: left as is, with a TODO.
   */
  | { kind: "unsupported"; reason: string };

const core: Mapping = { kind: "core" };
const addon = (path: string, name: string): Mapping => ({ kind: "addon", path, name });
const unsupported = (reason: string): Mapping => ({ kind: "unsupported", reason });

const weeks = addon("weeks", "weeks");
const isToday = addon("is-today", "isToday");
const localeData = addon("locale-data", "localeData");
const inputs = addon("inputs", "inputs");

export const plugins: Readonly<Record<string, Mapping>> = {
  advancedFormat: addon("advanced-format", "advancedFormat"),
  arraySupport: inputs,
  badMutable: unsupported("yuga is immutable by design (badMutable is not planned)"),
  bigIntSupport: inputs,
  buddhistEra: addon("buddhist-era", "buddhistEra"),
  calendar: addon("calendar", "calendar"),
  customParseFormat: addon("custom-parse-format", "customParseFormat"),
  dayOfYear: addon("day-of-year", "dayOfYear"),
  devHelper: unsupported("devHelper is a Moment.js migration helper (not planned)"),
  duration: addon("duration", "duration"),
  isBetween: addon("is-between", "isBetween"),
  isLeapYear: addon("is-leap-year", "isLeapYear"),
  isMoment: unsupported("isMoment is a Moment.js migration helper (not planned)"),
  isSameOrAfter: core,
  isSameOrBefore: core,
  isToday,
  isTomorrow: isToday,
  isYesterday: isToday,
  isoWeek: weeks,
  isoWeeksInYear: weeks,
  localeData,
  localizedFormat: addon("localized-format", "localizedFormat"),
  minMax: addon("min-max", "minMax"),
  negativeYear: core,
  objectSupport: inputs,
  pluralGetSet: unsupported(
    "yuga has no plural getters and setters (pluralGetSet is not planned): use the singular method, minutes() is minute()"
  ),
  preParsePostFormat: addon("pre-parse-post-format", "preParsePostFormat"),
  quarterOfYear: core,
  relativeTime: addon("relative-time", "relativeTime"),
  timezone: core,
  toArray: addon("to-array", "toArray"),
  toObject: addon("to-object", "toObject"),
  updateLocale: localeData,
  utc: core,
  weekOfYear: weeks,
  weekYear: weeks,
  weekday: weeks,
};

/**
 * The type names Day.js exports (`import type { Dayjs } from "dayjs"`, or `dayjs.Dayjs`) and the
 * yuga type that replaces each. `Yuga` is a top-level export, the others live in the `yuga`
 * namespace (`yuga.Parsable`).
 */
export const types: Readonly<Record<string, { top: boolean; name: string }>> = {
  Dayjs: { top: true, name: "Yuga" },
  ConfigType: { top: false, name: "Parsable" },
  OpUnitType: { top: false, name: "Unit" },
  UnitType: { top: false, name: "Unit" },
  QUnitType: { top: false, name: "Unit" },
  ManipulateType: { top: false, name: "Unit" },
  Duration: { top: false, name: "Duration" },
  Locale: { top: false, name: "Locale" },
};

const docs = "https://yuga.igan.dev/about/dayjs-parity/";

export const links = {
  differences: `${docs}#intentional-differences`,
  internals: `${docs}#plugin-internals`,
  plugins: "https://yuga.igan.dev/start/from-dayjs/#plugins",
  locale: `${docs}#locale`,
} as const;
