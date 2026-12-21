import { test } from "vitest";
import { yuga } from "yugajs";
import { buddhistEra } from "yugajs/addons/buddhist-era";

const factory = yuga.with(buddhistEra);

export const formatted: string = factory().format("BB BBBB");

test("addons/buddhist-era types", () => {});
