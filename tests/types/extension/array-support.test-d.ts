import { test } from "vitest";
import { yuga } from "yugajs";
import { arraySupport } from "yugajs/extension/array-support";

yuga.extend(arraySupport);

const array: yuga.ExpandableParsable["array"] = [2024, 4, 15];

export const day: yuga.Yuga = yuga([2024, 4, 15, 10, 20]);
export const utc: yuga.Yuga = yuga.utc(array);
export const epoch: number = yuga.$.fromWall([2024, 4, 15, 0, 0, 0, 0], "Asia/Tokyo");

test("extension/array-support types", () => {});
