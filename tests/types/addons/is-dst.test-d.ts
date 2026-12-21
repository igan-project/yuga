import { test } from "vitest";
import { yuga } from "yugajs";
import { isDST } from "yugajs/addons/is-dst";

yuga.extend(isDST);

export const dst: boolean = yuga().isDST();

test("addons/is-dst types", () => {});
