import { test } from "vitest";
/*
 * `import type {} from "yugajs/declarations/internal"` opens the members hidden from instances
 * again: the short getters and the `$` fields. Without it they are errors (see `core.test-d.ts`).
 */
// oxlint-disable-next-line unicorn/require-module-specifiers
import type {} from "yugajs/declarations/internal";
import { yuga } from "yugajs";

const day = yuga("2024-05-15 10:20");

export const values: yuga.Fields.Values = {
  ns: 0,
  us: 0,
  ms: 0,
  s: 0,
  m: 20,
  h: 10,
  d: 3,
  D: 15,
  M: 4,
  q: 2,
  y: 2024,
};
export const state: [
  yuga.Fields.Valid,
  yuga.Fields.Epoch,
  yuga.Fields.Zone,
  yuga.Fields.Locale,
  yuga.Fields.Chronology,
  yuga.Fields.Temporal,
] = ["$v", "$e", "$z", "$l", "$k", "$T"];
export const marker: yuga.Fields.Marker = "$isYugaClass";
// `w` is only there with the weeks addon, so it may be `undefined`, and it isn't one of the values.
export const week: number | undefined = day.w;
// @ts-expect-error -- Not a value of the fields, only `yugajs/addons/weeks` adds it.
export const weekValue: yuga.Fields.Values["w"] = 1;
export const valid: boolean = day.$v;
export const epoch: number = day.$e;
export const zone: string | undefined = day.$z;
export const localeName: string = day.$l;
export const chronology: string = day.$k;
export const temporal: Temporal.ZonedDateTime | null = day.$T;
export const cached: number =
  day.y + day.M + day.D + day.d + day.h + day.m + day.s + day.ms + day.q;

test("should type the members that the internal declaration opens", () => {});
