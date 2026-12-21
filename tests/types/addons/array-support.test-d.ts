import { test } from "vitest";
import { yuga } from "yugajs";
import { arraySupport } from "yugajs/addons/array-support";

const factory = yuga.with(arraySupport);

const array: yuga.ExpandableParsable["array"] = [2024, 4, 15];

export const day: yuga.Yuga = factory([2024, 4, 15, 10, 20]);
export const utc: yuga.Yuga = factory.utc(array);
export const epoch: number = factory.$.fromWall([2024, 4, 15, 0, 0, 0, 0], "Asia/Tokyo");

test("addons/array-support types", () => {});
