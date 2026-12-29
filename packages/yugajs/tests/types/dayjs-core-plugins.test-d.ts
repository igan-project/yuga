import { test } from "vitest";
/*
 * The API of the Day.js plugins that yuga has in core (no addon to install), one section each.
 */
import { yuga as base, type yuga as yugaType } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { diff } from "yugajs/addons/diff";
import { setters } from "yugajs/addons/setters";
import { weeks } from "yugajs/addons/weeks";
import { zoneNames } from "yugajs/addons/zone-names";

// NOTE: `diff` and `offsetName` are addons now, `week()` is `yugajs/addons/weeks`, the rest of these plugins is core.
const yuga = base.with(diff, zoneNames, bounds, setters, weeks);

const day = yuga("2024-05-15T10:20:30Z");

// utc
export const utc: yugaType.Yuga[] = [
  yuga.utc(),
  yuga.utc("2024-05-15"),
  day.utc(),
  day.utc(true),
  day.local(),
  day.local(true),
  day.utcOffset(60),
  day.utcOffset("+05:30", true),
  day.utcOffset(-240, false),
];
export const isUtc: boolean = day.isUTC();
export const offset: string | null = day.offset;
// @ts-expect-error -- utcOffset() only converts, `offset` reads.
day.utcOffset();

// timezone
export const tz: yugaType.Yuga[] = [
  yuga.tz("2024-05-15 10:20"),
  yuga.tz("2024-05-15 10:20", "Asia/Tokyo"),
  day.tz("Asia/Tokyo"),
  day.tz("Asia/Tokyo", true),
];
export const zone: string | null = day.timeZoneId;
export const guessed: string = yuga.tz.guess();
export const defaulted: [
  yugaType.Factory<"bounds" | "diff" | "zoneNames" | "setters" | "weeks">,
  string | null,
] = [yuga.tz.default("Asia/Tokyo"), yuga.tz.default()];
export const names: string[] = [day.offsetName(), day.offsetName("short"), day.offsetName("long")];

// isSameOrBefore and isSameOrAfter
export const sameOr: boolean[] = [
  day.isSameOrBefore("2024-05-16"),
  day.isSameOrBefore(yuga(), "day"),
  day.isSameOrBefore(yuga(), "isoWeek"),
  day.isSameOrAfter(new Date()),
  day.isSameOrAfter(yuga(), "month"),
  day.isSameOrAfter(yuga(), "isoWeek"),
];

// quarterOfYear
export const quarter: number = day.quarter;
export const quarterSet: yugaType.Yuga = day.set("quarter", 2);
export const quarters: (yugaType.Yuga | number)[] = [
  day.add(1, "quarter"),
  day.add(1, "Q"),
  day.subtract(1, "quarters"),
  day.startOf("quarter"),
  day.endOf("Q"),
  day.diff(yuga(), "quarter"),
  day.diff(yuga(), "Q", true),
];

// isoWeek (the units in core, the methods are in the weeks addon)
export const isoWeeks: yugaType.Yuga[] = [day.startOf("isoWeek"), day.endOf("isoWeek")];

// weekOfYear
export const week: number = day.weekOfYear;
export const weekSet: yugaType.Yuga = day.set("weekOfYear", 10);

// negativeYear
export const negative: yugaType.Yuga = yuga("-002024-05-15");

// Without the weeks addon
// @ts-expect-error needs yugajs/addons/weeks
void base("2024-05-15").weekOfYear;
// @ts-expect-error needs yugajs/addons/weeks
void base("2024-05-15").localeDayOfWeek;

test("dayjs-core-plugins types", () => {});
