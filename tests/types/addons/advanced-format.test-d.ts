import { test } from "vitest";
import { yuga } from "yugajs";
import { advancedFormat } from "yugajs/addons/advanced-format";

const extension: yuga.Addon<undefined> = advancedFormat;

const factory = yuga.with(advancedFormat);

export const formatted: string = factory().format("X x k kk wo gggg GGGG z zzz");
export { extension };

test("addons/advanced-format types", () => {});
