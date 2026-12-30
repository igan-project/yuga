import { test } from "vitest";
import { yuga as base, type yuga as yugaType } from "yugajs";
import { recurrence } from "yugajs/addons/recurrence";

// NOTE: Only the recurrence addon, so `duration` reads as ISO 8601 text (a program that also has
// the duration addon's types reads it as a `yugaType.Duration`, see `recurrence.test-d.ts`).
const yuga = base.with(recurrence);

const read = yuga.recurrence({ frequency: "day" });
const rule = <Exclude<typeof read, yugaType.InvalidBrand>>read;

export const text: string | null = rule.duration();
// @ts-expect-error not a duration without the duration addon
export const notDuration: yugaType.Duration | null = rule.duration();

test("recurrence duration without the duration plugin", () => {});
