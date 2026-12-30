import { test } from "vitest";
/*
 * `import type {} from "yugajs/declarations/internal"` opens the members hidden from instances
 * again: the `$` fields. Without it they are errors (see `core.test-d.ts`).
 */
// oxlint-disable-next-line unicorn/require-module-specifiers
import type {} from "yugajs/declarations/internal";
import { yuga } from "yugajs";

const day = yuga("2024-05-15 10:20");

export const valid: boolean = day.$v;
export const epoch: number = day.$e;
export const zone: string | undefined = day.$z;
export const localeName: string = day.$l;
export const chronology: string = day.$k;
export const temporal: Temporal.ZonedDateTime | null = day.$T;

test("should type the members that the internal declaration opens", () => {});
