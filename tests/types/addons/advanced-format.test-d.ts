import { test } from "vitest";
import { yuga } from "yugajs";
import { advancedFormat } from "yugajs/addons/advanced-format";

const extension: yuga.Extension<undefined> = advancedFormat;

yuga.extend(advancedFormat);

export const formatted: string = yuga().format("X x k kk wo gggg GGGG z zzz");
export { extension };

test("addons/advanced-format types", () => {});
