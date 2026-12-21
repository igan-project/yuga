import { test } from "vitest";
import { yuga } from "yugajs";
import { bigIntSupport } from "yugajs/addons/big-int-support";

const factory = yuga.with(bigIntSupport);

const value: yuga.ExpandableParsable["bigInt"] = 1715768400000n;

export const day: yuga.Yuga = factory(value);
export const unix: yuga.Yuga = factory.unix(1715768400n);

test("addons/big-int-support types", () => {});
