import { test } from "vitest";
import { yuga } from "yugajs";
import { parseZone } from "yugajs/plugin/parse-zone";

yuga.plug(parseZone);

export const results: yuga.Yuga[] = [
  yuga.parseZone("2024-01-01T10:00:00+05:00"),
  yuga.parseZone(),
  yuga.parseZone(new Date()),
  yuga.parseZone(0),
  yuga.parseZone(yuga()),
  yuga.parseZone("2024-01-01 10:00 +05:00", "YYYY-MM-DD HH:mm Z"),
  yuga.parseZone("2024-01-01 10:00 +05:00", ["YYYY-MM-DD HH:mm Z", "YYYY-MM-DD"]),
  yuga.parseZone("2024-01-01 10:00 +05:00", "YYYY-MM-DD HH:mm Z", true),
  yuga.parseZone("2024-01-01 10:00 +05:00", "YYYY-MM-DD HH:mm Z", "fr"),
  yuga.parseZone("2024-01-01 10:00 +05:00", "YYYY-MM-DD HH:mm Z", "fr", true),
  yuga.parseZone("2024-01-01 10:00 +05:00", undefined, "fr"),
];

export const offset: number = yuga.parseZone("2024-01-01T10:00:00+05:00").utcOffset();

// NOTE: Core's offset of the last string it parsed, the text as written.
export const parsed: string | undefined = yuga.$.offset;

// @ts-expect-error -- not an options object, the arguments are Moment.js's.
yuga.parseZone("2024-01-01", { utc: true });

test("plugin/parse-zone types", () => {});
