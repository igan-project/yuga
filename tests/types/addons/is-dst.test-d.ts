import { test } from "vitest";
import { yuga } from "yugajs";
import { isDST } from "yugajs/addons/is-dst";

const factory = yuga.with(isDST);

export const dst: boolean = factory().isDST();

test("addons/is-dst types", () => {});
