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
const hasAny = (values: Values, names: string): boolean =>
  names.split(" ").some((name) => values[name] !== undefined);

/**
 * The date moved until a field of it is `value`, `step` days for each of the field's. Past the last
 * one of its year, the last one (`null` to reject it).
 */
const moveTo = (
  date: yuga.Yuga,
  name: string,
  value: number,
  step: number,
  reject: boolean
): yuga.Yuga | null => {
  const read = (of: yuga.Yuga): number => (<yuga.Yuga & Values>of)[name]!;
  const at = read(date);
  const moved = (to: number): yuga.Yuga => date.add(<0>((to - at) * step), "day");
  // NOTE: No year has as many, a larger value isn't walked back from.
  let to = Math.min(value, 1e4);
  let landed: number;

  // NOTE: Past the last one is one of a later year, that many less, until it's the year's.
  while (to > 1 && (landed = read(moved(to))) !== to) {
    if (reject) return null;

    to -= landed < to ? landed : 1;
  }

  return moved(to);
};

/**
 * `dayOfYear`'s setting (`yugajs/addons/day-of-year`).
 */
export const dayOfYearSetting: Setting = (date, value, values, reject) =>
  hasAny(values, "month monthCode day quarter dayOfWeek localeDayOfWeek weekOfYear localeWeek")
    ? null
    : moveTo(date, "dayOfYear", value, 1, reject);

/**
 * `weekOfYear`'s setting (`yugajs/addons/weeks` and `periods`).
 */
export const weekOfYearSetting: Setting = (date, value, values, reject) => {
  if (hasAny(values, "month monthCode day quarter localeWeek localeDayOfWeek")) return null;

  const { dayOfWeek } = values;

  // NOTE: The week and weekday together: a week that isn't whole (`periods`) may lack the weekday
  // of the date, so the date isn't moved to the week first. The weeks from the date's week, then a
  // week either side where the count is off by one.
  if (dayOfWeek !== undefined && !(dayOfWeek > 7 && reject)) {
    const read = (of: yuga.Yuga): number => (<yuga.Yuga & Values>of)["weekOfYear"]!;
    const days = (value - read(date)) * 7 + Math.min(dayOfWeek, 7) - date.dayOfWeek;

    for (const off of [0, -7, 7]) {
      const found = date.add(<0>(days + off), "day");

      if (read(found) === value) {
        delete values["dayOfWeek"];
        return found;
      }
    }

    if (reject) return null;
  }

  return moveTo(date, "weekOfYear", value, 7, reject);
};

/**
 * `localeWeek`'s setting (`yugajs/addons/weeks`): `dayOfWeek` with it is a day of the locale's
 * week.
 */
export const localeWeekSetting: Setting = (date, value, values, reject) => {
  if (hasAny(values, "month monthCode day quarter")) return null;

  const week = moveTo(date, "localeWeek", value, 7, reject);
  const { dayOfWeek } = values;

  if (!week || dayOfWeek === undefined) return week;
  if (dayOfWeek > 7 && reject) return null;

  delete values["dayOfWeek"];

  const at = (<yuga.Yuga & Values>week)["localeDayOfWeek"]! - 1;
  const days = (at + Math.min(dayOfWeek, 7) - week.dayOfWeek + 7) % 7;

  return week.add(<0>(days - at), "day");
};

/**
 * `localeDayOfWeek`'s setting (`yugajs/addons/weeks`).
 */
export const localeDayOfWeekSetting: Setting = (date, value, values, reject) =>
  hasAny(values, "day dayOfWeek") || (value > 7 && reject)
    ? null
    : date.add(<0>(Math.min(value, 7) - (<yuga.Yuga & Values>date)["localeDayOfWeek"]!), "day");
