import { yuga } from "yugajs";

/**
 * The year the week of an instance belongs to, for weeks starting on `weekStart` (0 is Sunday)
 * whose first week of the year has at least `yearStart` days in it (the same arguments as
 * `yuga.$.weekOfYear`, ISO weeks are 1 and 4). `NaN` when invalid.
 *
 * NOTE: Derived from the week number, so the week and its year can't disagree: the first week of
 * January that is numbered 52 or 53 belongs to the previous year, and week 1 in December to the
 * next.
 */
export const weekYear = (instance: yuga.Yuga, weekStart: number, yearStart: number): number => {
  const week = yuga.$.weekOfYear(instance, weekStart, yearStart);
  // NOTE: The ISO year and month, the weeks are the same in every calendar.
  const [y, M] = <[number, number]>yuga.$.isoWallOf(instance);

  return M === 11 && week === 1 ? y + 1 : M === 0 && week > 51 ? y - 1 : y;
};
