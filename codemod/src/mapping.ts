/**
 * Where every official Day.js plugin goes in yugajs.
 *
 * Built from `src/extension`, `src/plugin`, `tests/types/dayjs-core-plugins.test-d.ts` and the docs
 * ("Migrate from Day.js" and "Day.js parity"). The key is the file name under `dayjs/plugin/`.
 */
export type Mapping =
  /**
   * Part of yuga's core: no import, no `extend`.
   */
  | { kind: "core" }
  /**
   * `yuga.extend(name)`, from `yugajs/extension/<path>`.
   */
  | { kind: "extension"; path: string; name: string }
  /**
   * `yuga.plug(name)`, from `yugajs/plugin/<path>`.
   */
  | { kind: "plugin"; path: string; name: string }
  /**
   * No equivalent: left as is, with a TODO.
   */
  | { kind: "unsupported"; reason: string };

const core: Mapping = { kind: "core" };
const extension = (path: string, name: string): Mapping => ({ kind: "extension", path, name });
const plugin = (path: string, name: string): Mapping => ({ kind: "plugin", path, name });
const unsupported = (reason: string): Mapping => ({ kind: "unsupported", reason });

const weeks = extension("weeks", "weeks");
const isToday = extension("is-today", "isToday");
const localeData = plugin("locale-data", "localeData");

export const plugins: Readonly<Record<string, Mapping>> = {
  advancedFormat: extension("advanced-format", "advancedFormat"),
  arraySupport: extension("array-support", "arraySupport"),
  badMutable: unsupported("yuga is immutable by design (badMutable is not planned)"),
  bigIntSupport: extension("big-int-support", "bigIntSupport"),
  buddhistEra: extension("buddhist-era", "buddhistEra"),
  calendar: extension("calendar", "calendar"),
  customParseFormat: extension("custom-parse-format", "customParseFormat"),
  dayOfYear: extension("day-of-year", "dayOfYear"),
  devHelper: unsupported("devHelper is a Moment.js migration helper (not planned)"),
  duration: plugin("duration", "duration"),
  isBetween: extension("is-between", "isBetween"),
  isLeapYear: extension("is-leap-year", "isLeapYear"),
  isMoment: unsupported("isMoment is a Moment.js migration helper (not planned)"),
  isSameOrAfter: core,
  isSameOrBefore: core,
  isToday,
  isTomorrow: isToday,
  isYesterday: isToday,
  isoWeek: weeks,
  isoWeeksInYear: weeks,
  localeData,
  localizedFormat: extension("localized-format", "localizedFormat"),
  minMax: plugin("min-max", "minMax"),
  negativeYear: core,
  objectSupport: extension("object-support", "objectSupport"),
  pluralGetSet: extension("plural-get-set", "pluralGetSet"),
  preParsePostFormat: extension("pre-parse-post-format", "preParsePostFormat"),
  quarterOfYear: core,
  relativeTime: extension("relative-time", "relativeTime"),
  timezone: core,
  toArray: extension("to-array", "toArray"),
  toObject: extension("to-object", "toObject"),
  updateLocale: localeData,
  utc: core,
  weekOfYear: core,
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
