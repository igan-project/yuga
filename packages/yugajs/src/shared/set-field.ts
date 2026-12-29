import type { yuga } from "yugajs";

/**
 * The fields `set` was given.
 */
export type Values = Partial<Record<string, number>>;

/**
 * How an addon sets a field of its own: the date (noon of a day, UTC, in its calendar) with the
 * field applied, `null` when there's none. `monthCode` gets the first day of the year and gives a
 * date of its month.
 */
export type Setting = (
  date: yuga.Yuga,
  value: number,
  values: Values,
  reject: boolean
) => yuga.Yuga | null;

export type Settings = Record<string, Setting>;

/**
 * The fields of the addons a factory has, by name, read by `set`.
 */
export const settingsOf = ($: object): Settings =>
  ((<{ settings?: Settings }>$).settings ??= Object.create(null));

/**
 * Whether any of the fields (names with a space between) is given.
 */
export const hasAny = (values: Values, names: string): boolean =>
  names.split(" ").some((name) => values[name] !== undefined);

/**
 * The date moved until a field of it is `value`, `step` days for each of the field's. Past the last
 * one of its year, the last one (`null` to reject it).
 *
 * @param max - No year has as many.
 */
const moveTo = (
  date: yuga.Yuga,
  name: string,
  value: number,
  step: number,
  max: number,
  reject: boolean
): yuga.Yuga | null => {
  const read = (of: yuga.Yuga): number => (<Values>(<unknown>of))[name]!;
  const at = read(date);
  const moved = (to: number): yuga.Yuga => date.add((to - at) * step, "day");
  let to = Math.min(value, max);

  // NOTE: Past the last one is one of the next year, one less until it's the year's.
  if (read(moved(to)) !== to) {
    if (reject) return null;

    while (to > 1 && read(moved(to)) !== to) to--;
  }

  return moved(to);
};

/**
 * `dayOfYear`'s setting (`yugajs/addons/day-of-year`).
 */
export const dayOfYearSetting: Setting = (date, value, values, reject) =>
  hasAny(
    values,
    "month monthCode day quarter dayOfWeek localeDayOfWeek weekOfYear localeWeek"
  )
    ? null
    : moveTo(date, "dayOfYear", value, 1, 400, reject);

/**
 * `weekOfYear`'s setting (`yugajs/addons/weeks` and `periods`).
 */
export const weekOfYearSetting: Setting = (date, value, values, reject) =>
  hasAny(values, "month monthCode day quarter localeWeek localeDayOfWeek")
    ? null
    : moveTo(date, "weekOfYear", value, 7, 60, reject);

/**
 * `localeWeek`'s setting (`yugajs/addons/weeks`): `dayOfWeek` with it is a day of the locale's week.
 */
export const localeWeekSetting: Setting = (date, value, values, reject) => {
  if (hasAny(values, "month monthCode day quarter")) return null;

  const week = moveTo(date, "localeWeek", value, 7, 60, reject);
  const { dayOfWeek } = values;

  if (!week || dayOfWeek === undefined) return week;
  if (dayOfWeek > 7 && reject) return null;

  delete values["dayOfWeek"];

  const at = (<Values>(<unknown>week))["localeDayOfWeek"]! - 1;
  const days = (at + Math.min(dayOfWeek, 7) - week.dayOfWeek + 7) % 7;

  return week.add(days - at, "day");
};

/**
 * `localeDayOfWeek`'s setting (`yugajs/addons/weeks`).
 */
export const localeDayOfWeekSetting: Setting = (date, value, values, reject) =>
  hasAny(values, "day dayOfWeek") || (value > 7 && reject)
    ? null
    : date.add(Math.min(value, 7) - (<Values>(<unknown>date))["localeDayOfWeek"]!, "day");
