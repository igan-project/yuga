import { test } from "vitest";
import { yuga } from "yugajs";
import { customParseFormat } from "yugajs/addons/custom-parse-format";

const factory = yuga.with(customParseFormat);

export const days: yuga.Yuga[] = [
  factory("15/05/2024", "DD/MM/YYYY"),
  factory("15 mai 2024", "D MMMM YYYY", "fr"),
  factory("2024-02-30", "YYYY-MM-DD", true),
  factory.utc("15/05/2024", "DD/MM/YYYY"),
  factory.tz("15/05/2024 10:20", "DD/MM/YYYY HH:mm", "Asia/Tokyo"),
];
export const year: number = factory.$.parseTwoDigitYear("24");

test("addons/custom-parse-format types", () => {});
