/*
 * A calculation with a number written in the code gives a valid value, one with a `number` gives a
 * value that may be invalid (#733): `dist` through the package's `exports`.
 */
import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { businessDays } from "yugajs/addons/business-days";
import { duration } from "yugajs/addons/duration";
import { inputs } from "yugajs/addons/inputs";
import { interval } from "yugajs/addons/interval";
import { periods } from "yugajs/addons/periods";
import { round } from "yugajs/addons/round";
import { setters } from "yugajs/addons/setters";

const all = yuga.with(businessDays, duration, inputs, interval, periods, round, setters);

type Ids = typeof all extends yuga.Factory<infer I extends string> ? I : never;
type Valid = yuga.Yuga<Ids>;
type Unchecked = yuga.Yuga.Unchecked<Ids>;

declare const date: Valid;
declare const n: number;
declare const big: bigint;
declare const oneOrTwo: 1 | 2;
declare const length: yuga.Duration<Ids>;
declare const temporal: Temporal.Duration;

test("add and subtract", () => {
  expectTypeOf(date.add(1, "day")).toEqualTypeOf<Valid>();
  expectTypeOf(date.add(oneOrTwo, "days")).toEqualTypeOf<Valid>();
  expectTypeOf(date.add(-1, "month")).toEqualTypeOf<Valid>();
  expectTypeOf(date.add(0.5, "d")).toEqualTypeOf<Valid>();
  expectTypeOf(date.add(1n, "day")).toEqualTypeOf<Valid>();
  expectTypeOf(date.subtract(1)).toEqualTypeOf<Valid>();
  expectTypeOf(date.add(n, "day")).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.add(big, "day")).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.subtract(n)).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.add({ days: 1, hours: 2 })).toEqualTypeOf<Valid>();
  expectTypeOf(date.add({ days: n, hours: 2 })).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.subtract({ days: n })).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.add(length)).toEqualTypeOf<Valid>();
  expectTypeOf(date.subtract(length)).toEqualTypeOf<Valid>();
  expectTypeOf(date.add(temporal)).toEqualTypeOf<Valid>();

  // @ts-expect-error -- no unit.
  date.add(1, "daz");
  // @ts-expect-error -- no unit.
  date.add(n, "daz");
  // @ts-expect-error -- the sum of a `number` amount may be invalid.
  date.add(1, "day").add(n, "day").add(1, "day");

  for (let i = 0; i < 7; i++) {
    const day = date.add(i, "day");

    expectTypeOf(day).toEqualTypeOf<Unchecked>();
    if (day.isValid()) expectTypeOf(day.add(1, "day")).toEqualTypeOf<Valid>();
    expectTypeOf(day.or(date).add(1, "day")).toEqualTypeOf<Valid>();
  }

  const days = all.interval({ start: date, duration: { days: 7 } });

  expectTypeOf([...days.iterate(1, "day")]).toEqualTypeOf<Valid[]>();
  for (const day of days.iterate(n, "day")) expectTypeOf(day).toEqualTypeOf<Valid>();
});

test("set, business days and durations", () => {
  expectTypeOf(date.set("hour", 1)).toEqualTypeOf<Valid>();
  expectTypeOf(date.set("hour", n)).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.set({ hour: 1, minute: 2 })).toEqualTypeOf<Valid>();
  expectTypeOf(date.set({ hour: n, minute: 2 })).toEqualTypeOf<Unchecked>();

  const written = { hour: 1 } as const;
  const widened = { hour: 1 };

  expectTypeOf(date.set(written)).toEqualTypeOf<Valid>();
  expectTypeOf(date.set(widened)).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.businessAdd(1)).toEqualTypeOf<Valid>();
  expectTypeOf(date.businessAdd(n)).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.businessSubtract(n, "week")).toEqualTypeOf<Unchecked>();

  type Length = yuga.Duration<Ids>;
  type MaybeLength = yuga.Duration.Unchecked<Ids>;

  expectTypeOf(length.add(1, "day")).toEqualTypeOf<Length>();
  expectTypeOf(length.add({ days: 1 })).toEqualTypeOf<Length>();
  expectTypeOf(length.subtract(length)).toEqualTypeOf<Length>();
  expectTypeOf(length.add(temporal)).toEqualTypeOf<Length>();
  expectTypeOf(length.add(n, "day")).toEqualTypeOf<MaybeLength>();
  expectTypeOf(length.subtract({ days: n })).toEqualTypeOf<MaybeLength>();
});

test("an interval of a date and a duration", () => {
  type Span = yuga.Interval<Ids>;
  type MaybeSpan = yuga.Interval.Unchecked<Ids>;

  expectTypeOf(all.interval({ start: date, duration: { days: 7 } })).toEqualTypeOf<Span>();
  expectTypeOf(all.interval({ end: date, duration: { days: 7 } })).toEqualTypeOf<Span>();
  expectTypeOf(all.interval({ start: date, duration: 1000 })).toEqualTypeOf<Span>();
  expectTypeOf(all.interval({ start: date, duration: { days: -7 } })).toEqualTypeOf<MaybeSpan>();
  expectTypeOf(all.interval({ start: date, duration: { days: n } })).toEqualTypeOf<MaybeSpan>();
  expectTypeOf(all.interval({ start: date, duration: "P7D" })).toEqualTypeOf<MaybeSpan>();
  expectTypeOf(all.interval({ start: date, duration: length })).toEqualTypeOf<MaybeSpan>();
  expectTypeOf(
    all.interval({ start: "2024-05-15", duration: { days: 7 } })
  ).toEqualTypeOf<MaybeSpan>();
});

const wrapAdd = <N extends number>(x: N): Unchecked => date.add(x, "day");
const wrapSubtract = <N extends number>(x: N): Unchecked => date.subtract(x);
const wrapSet = <N extends number>(x: N): Unchecked => date.set("hour", x);
const wrapBusiness = <N extends number>(x: N): Unchecked => date.businessAdd(x);
const wrapGrow = <N extends number>(x: N): yuga.Duration.Unchecked<Ids> => length.add(x, "day");
const wrapHalf = <const N extends 15 | 30>(x: N): Unchecked => date.round(x, "minute");
const wrapFloor = <const N extends 15 | 30>(x: N): Unchecked => date.floor(x, "minute");
const wrapCeil = <const N extends 15 | 30>(x: N): Unchecked => date.ceil(x, "minute");
const wrapUnit = <U extends yuga.Unit>(u: U): Unchecked => date.round(1, u);

test("generic wrappers compile", () => {
  for (const made of [
    wrapAdd,
    wrapSubtract,
    wrapSet,
    wrapBusiness,
    wrapGrow,
    wrapHalf,
    wrapFloor,
    wrapCeil,
    wrapUnit,
  ])
    expectTypeOf(made).toBeFunction();
});

test("offsets and period starts of either kind", () => {
  const offset = (flag: boolean): Valid => date.utcOffset(flag ? 60 : "+05:00");

  expectTypeOf(offset).toBeFunction();
  // @ts-expect-error -- a day or more.
  date.utcOffset(n > 0 ? 6000 : "+05:00");

  const starts = (year: `${number}-${number}`, day: `${number}:${number}`): Unchecked =>
    all.periods(date, { year, day });

  expectTypeOf(starts).toBeFunction();
});

// NOTE: The example of `yuga.ValueClass`'s JSDoc.
class Week implements yuga.ValueClass<Week, "unreadable"> {
  declare or: yuga.ValueClass<Week, "unreadable">["or"];

  constructor(readonly number: number) {}

  get reason(): "unreadable" | null {
    return Number.isNaN(this.number) ? "unreadable" : null;
  }

  isValid(): boolean {
    return this.reason === null;
  }
}
Week.prototype.or = function <This, F>(this: This, fallback: F) {
  return (<Week>this).isValid() ? <Exclude<This, yuga.InvalidBrand>>this : fallback;
};

test("an addon's own kind of value", () => {
  expectTypeOf(new Week(1).or(null)).toEqualTypeOf<Week | null>();
});

type Days = number & { readonly __days: true };

declare const flavored: number & { readonly __flavor?: "days" };
declare const days: Days;
declare const bigDays: bigint & { readonly __days: true };
declare const oneOrDays: 1 | Days;

enum Step {
  One = 1,
  Fifteen = 15,
}

// NOTE: A branded number has any value, it is a `number`, not one written in the code.
test("a branded number is a number", () => {
  type MaybeLength = yuga.Duration.Unchecked<Ids>;

  expectTypeOf(date.add(days, "day")).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.add(flavored, "day")).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.add(oneOrDays, "day")).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.subtract(bigDays)).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.add({ days })).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.set("day", days)).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.set({ day: days })).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.set({ day: days, hour: 1 })).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.businessAdd(days)).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.businessSubtract(days)).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.round(days, "minute")).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.floor(days, "minute")).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.ceil(days, "minute")).toEqualTypeOf<Unchecked>();
  expectTypeOf(date.utcOffset(days)).toEqualTypeOf<Unchecked>();
  expectTypeOf(all.periods(date, { month: days, week: days })).toEqualTypeOf<Unchecked>();
  expectTypeOf(all.duration({ days })).toEqualTypeOf<MaybeLength>();
  expectTypeOf(all.duration(days, "day")).toEqualTypeOf<MaybeLength>();
  expectTypeOf(length.add(days, "day")).toEqualTypeOf<MaybeLength>();
  expectTypeOf(length.add({ days })).toEqualTypeOf<MaybeLength>();
  expectTypeOf(all({ day: days })).toEqualTypeOf<Unchecked>();
  expectTypeOf(all.interval({ start: date, duration: { days } })).toEqualTypeOf<
    yuga.Interval.Unchecked<Ids>
  >();
  expectTypeOf(all.interval({ start: date, duration: days })).toEqualTypeOf<
    yuga.Interval.Unchecked<Ids>
  >();
});

test("a member of a numeric enum is written in the code", () => {
  expectTypeOf(date.add(Step.One, "day")).toEqualTypeOf<Valid>();
  expectTypeOf(date.set("day", Step.One)).toEqualTypeOf<Valid>();
  expectTypeOf(date.businessAdd(Step.One)).toEqualTypeOf<Valid>();
  expectTypeOf(date.round(Step.Fifteen, "minute")).toEqualTypeOf<Valid>();
  expectTypeOf(date.utcOffset(Step.Fifteen)).toEqualTypeOf<Valid>();
  expectTypeOf(all.duration({ days: Step.One })).toEqualTypeOf<yuga.Duration<Ids>>();
});
