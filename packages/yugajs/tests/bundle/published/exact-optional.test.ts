/**
 * An app with `exactOptionalPropertyTypes` can pass a value that may be `undefined` to an option,
 * the same as leaving it out, and a read-only list wherever a list is taken.
 */
import { afterAll, describe, expect, it } from "vitest";
import { addonsOf, allAddons, errorsOf, installApp, program, strict } from "./app.js";

const app = installApp();
const addons = addonsOf(app);

afterAll(app.remove);

const exact = {
  ...strict,
  lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
  exactOptionalPropertyTypes: true,
};

const errors = (name: string, code: string) => {
  const file = app.write(name, `${allAddons(addons)}\n${code}\n`);

  return errorsOf(program([file], exact), app);
};

describe("Optional values passed through", () => {
  it("should type every option that may be `undefined`", () => {
    const code = `
import type { yuga as Types } from "yugajs";
declare const text: string | undefined;
declare const flag: boolean | undefined;
declare const count: number | undefined;
declare const signal: AbortSignal | undefined;
yuga("2024", { zone: text, locale: text, format: text, strict: flag, utc: flag });
yuga().fromNow({ withoutSuffix: flag });
yuga().diff("2024", "d", { float: flag });
yuga().preciseDiff("2024", { largest: undefined, smallest: undefined });
yuga.duration(1).humanize({ withSuffix: flag });
yuga.duration(1).format({ precision: count, template: text, trim: undefined });
yuga.recurrence({ frequency: "daily", count, interval: count, until: text }).or(null)?.humanize({ zone: flag, start: flag });
yuga.recurrence({ frequency: "daily" }).or(null)?.with({ count });
yuga.recurrence({ frequency: "daily" }).or(null)?.next("2024", flag, { decided: undefined });
yuga.every("day", { zone: text, immediate: flag, signal });
yuga("2024", { chronology: text === "a" ? "iso8601" : undefined });
yuga.parseFormat("2024", { locale: text });
yuga.periods("2024", { year: undefined, week: undefined });
yuga().calendar("2024", { sameDay: text });
export const options: Types.Config = { parsable: text };
`;

    expect(errors("optional.ts", code)).toEqual([]);
  });
});

describe("Optional values of a definition", () => {
  it("should type `weekStart` and `yearStart` that may be `undefined`", () => {
    const code = `
declare const day: 0 | 1 | undefined;
declare const count: number | undefined;
yuga.define({ locales: { de: { weekStart: day } } });
yuga.define({ locales: { fr: { yearStart: count } } });
yuga.define({ locales: { es: { weekStart: count, yearStart: 4 } } });
`;

    expect(errors("define.ts", code)).toEqual([]);
  });

  it("should type the parts of a duration that may be `undefined`", () => {
    const code = `
declare const minutes: number | undefined;
yuga.duration({ h: 1, m: minutes });
yuga.duration(1).add({ minutes });
yuga.recurrence({ frequency: "daily", duration: { h: 1, m: minutes } });
`;

    expect(errors("duration.ts", code)).toEqual([]);
  });
});

describe("Read-only lists", () => {
  it("should be taken wherever a list is", () => {
    const code = `
declare const dates: readonly string[];
yuga.min(dates);
yuga.max(dates);
yuga.median(dates);
`;

    expect(errors("readonly.ts", code)).toEqual([]);
  });
});
