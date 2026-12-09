import { test } from "vitest";
import { yuga } from "yugajs";
import { isDST } from "yugajs/extension/is-dst";

yuga.extend(isDST);

export const dst: boolean = yuga().isDST();

test("extension/is-dst types", () => {});
