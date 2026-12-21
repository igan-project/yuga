import { test } from "vitest";
import { yuga } from "yugajs";
import { toObject } from "yugajs/addons/to-object";

yuga.with(toObject);

const { years, months, date, hours, minutes, seconds, milliseconds } = yuga().toObject();

export const parts: number[] = [years, months, date, hours, minutes, seconds, milliseconds];

test("addons/to-object types", () => {});
