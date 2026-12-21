import { test } from "vitest";
import { yuga } from "yugajs";
import { iso } from "yugajs/addons/iso";

const factory = yuga.with(iso);

export const zone: string = factory("2024-05-15T10:20:30+02:00[Europe/Paris]").tz();
export const chained: string = factory("2024-05-15T10:20:30Z").add(1, "day").format();

test("addons/iso types", () => {});
