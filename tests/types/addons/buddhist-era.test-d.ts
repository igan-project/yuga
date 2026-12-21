import { test } from "vitest";
import { yuga } from "yugajs";
import { buddhistEra } from "yugajs/addons/buddhist-era";

yuga.extend(buddhistEra);

export const formatted: string = yuga().format("BB BBBB");

test("addons/buddhist-era types", () => {});
