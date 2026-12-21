import { test } from "vitest";
import { yuga } from "yugajs";
import { toArray } from "yugajs/addons/to-array";

yuga.extend(toArray);

export const array: [number, number, number, number, number, number, number] = yuga().toArray();

test("addons/to-array types", () => {});
