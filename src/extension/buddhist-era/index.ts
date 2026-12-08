import { yuga } from "yugajs";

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
  yuga.$.formatToken("BBBB", ({ y }) => String(y + 543).padStart(4, "0"));
  yuga.$.formatToken("BB", ({ y }) =>
    String(y + 543)
      .slice(-2)
      .padStart(2, "0")
  );
};
