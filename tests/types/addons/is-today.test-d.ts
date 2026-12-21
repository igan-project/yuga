import { test } from "vitest";
import { yuga } from "yugajs";
import { isToday } from "yugajs/addons/is-today";

yuga.extend(isToday);

export const days: boolean[] = [yuga().isToday(), yuga().isTomorrow(), yuga().isYesterday()];

test("addons/is-today types", () => {});
