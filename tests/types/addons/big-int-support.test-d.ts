import { test } from "vitest";
import { yuga } from "yugajs";
import { bigIntSupport } from "yugajs/addons/big-int-support";

yuga.extend(bigIntSupport);

const value: yuga.ExpandableParsable["bigInt"] = 1715768400000n;

export const day: yuga.Yuga = yuga(value);
export const unix: yuga.Yuga = yuga.unix(1715768400n);

test("addons/big-int-support types", () => {});
