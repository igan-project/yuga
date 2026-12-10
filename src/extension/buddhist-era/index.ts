import { yuga } from "yugajs";

/**
 * The year of the Buddhist Era of an instance: its ISO year plus 543, the same in every calendar
 * (`yugajs/extension/calendar-systems`).
 */
const year = (instance: yuga.Yuga): string => String(yuga.$.isoWallOf(instance)[0]! + 543);

/**
 * Day.js's `buddhistEra` tokens, the year of the Buddhist Era (the year plus 543):
 *
 * - `BBBB` the year, at least 4 digits (`2567`).
 * - `BB` the last 2 digits of the year (`67`).
 *
 * NOTE: Day.js rewrites the template before formatting, here they are format tokens (the same
 * output, and brackets still escape them).
 */
export const buddhistEra: yuga.Extension<undefined> = () => {
  yuga.$.formatToken("BBBB", (instance) => year(instance).padStart(4, "0"));
  yuga.$.formatToken("BB", (instance) => year(instance).slice(-2).padStart(2, "0"));
};
