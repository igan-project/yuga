import { test } from "vitest";
import { yuga } from "yugajs";
import { format } from "yugajs/addons/format";
import { iso } from "yugajs/addons/iso";

const factory = yuga.with(iso, format);

export const zone: string | null = factory("2024-05-15T10:20:30+02:00[Europe/Paris]").or(
  factory()
).timeZoneId;
export const chained: string = factory("2024-05-15T10:20:30Z").or(factory()).add(1, "day").format();

test("addons/iso types", () => {});
