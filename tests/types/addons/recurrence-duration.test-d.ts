import { test } from "vitest";
import { yuga } from "yugajs";
import { recurrence } from "yugajs/addons/recurrence";

// NOTE: Only the recurrence plugin, so `duration` reads as ISO 8601 text (a program that also has
// the duration plugin's types reads it as a `yuga.Duration`, see `recurrence.test-d.ts`).
yuga.plug(recurrence);

export const text: string | null = yuga.recurrence({
  frequency: "day",
  duration: "P1D",
}).duration;
// @ts-expect-error not a duration without the duration plugin
export const notDuration: yuga.Duration | null = yuga.recurrence({
  frequency: "day",
}).duration;

test("recurrence duration without the duration plugin", () => {});
