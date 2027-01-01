// NOTE: The reading of a `monthCode` in the parts of a plain value: `yugajs/addons/chronology`'s,
// read by `yugajs/addons/plain`. Kept here, so an app without the one doesn't bundle it for the
// other.
import type { Setting } from "./set-field.js";

let byCode: Setting | undefined;

export const setMonthCode = (read: Setting): void => {
  byCode = read;
};

export const getMonthCode = (): Setting | undefined => byCode;
