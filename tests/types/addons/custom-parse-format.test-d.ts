import { test } from "vitest";
import { yuga } from "yugajs";
import { customParseFormat } from "yugajs/addons/custom-parse-format";

yuga.extend(customParseFormat);

export const days: yuga.Yuga[] = [
  yuga("15/05/2024", "DD/MM/YYYY"),
  yuga("15 mai 2024", "D MMMM YYYY", "fr"),
  yuga("2024-02-30", "YYYY-MM-DD", true),
  yuga.utc("15/05/2024", "DD/MM/YYYY"),
  yuga.tz("15/05/2024 10:20", "DD/MM/YYYY HH:mm", "Asia/Tokyo"),
];
export const year: number = yuga.$.parseTwoDigitYear("24");

test("addons/custom-parse-format types", () => {});
