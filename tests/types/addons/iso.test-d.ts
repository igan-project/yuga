import { test } from "vitest";
import { yuga } from "yugajs";
import { iso } from "yugajs/addons/iso";

yuga.extend(iso);

export const zone: string = yuga("2024-05-15T10:20:30+02:00[Europe/Paris]").tz();

test("addons/iso types", () => {});
