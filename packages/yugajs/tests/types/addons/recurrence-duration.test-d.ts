import { test } from "vitest";
import { yuga as base, type yuga as yugaType } from "yugajs";
import { recurrence } from "yugajs/addons/recurrence";

// NOTE: Only the recurrence addon, so `duration` reads as ISO 8601 text (a program that also has
// the duration addon's types reads it as a `yugaType.Duration`, see `recurrence.test-d.ts`).
const yuga = base.with(recurrence);

export const text: string | null = yuga
  .recurrence({
    frequency: "day",
    duration: "P1D",
  })
  .duration();
// @ts-expect-error not a duration without the duration addon
export const notDuration: yugaType.Duration | null = yuga
  .recurrence({
    frequency: "day",
  })
  .duration();

test("recurrence duration without the duration plugin", () => {});
