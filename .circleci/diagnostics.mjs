// TODO: Temporary (#152), remove before merging. Times yuga's per-call arithmetic (as written in
// `src`) against integer-only rewrites, to see which operations are slow on CI's x64 CPU.
import { DateTime } from "luxon";
import { yuga } from "../dist/index.js";

let compiled = 0;
const compile = (source, value) =>
  new Function("$", `return () => ${source}; // ${compiled++}`)(value);
const repeat = (fn) => () => {
  let result;
  for (let index = 0; index < 100; index++) result = fn();
  return result;
};
for (const fn of [() => 0, () => "", () => null, () => ({}), () => [], () => true]) repeat(fn)();

const fields = [2024, 4, 15, 10, 20, 30, 40, 3, 7200];

// NOTE: The same as `src/internal.ts`. Every case reads a copy of the fields (`[...fields]`): V8 folds
// reads of a constant array literal at compile time, which would time nothing.
const daysInMonth = (year, month) => {
  const index = month - Math.floor(month / 12) * 12;
  const fullYear = year + (month - index) / 12;
  return index === 1
    ? fullYear % 4 || (!(fullYear % 100) && fullYear % 400)
      ? 28
      : 29
    : 31 - ((index % 7) % 2);
};
// NOTE: Integer-only, when both are 32-bit integers (the fields cache).
const daysInMonthInt = (year, month) => {
  const index = month % 12;
  return month === 1
    ? (year & 3) === 0 && (year % 100 !== 0 || year % 400 === 0)
      ? 29
      : 28
    : 31 - ((index % 7) & 1);
};
const weekOf = (y, M, D, d, weekStart, minimalDays) => {
  const days = daysInMonth(y, 1) + 337;
  let day =
    ~~((367 * M + 5) / 12) +
    (M > 1 ? days - 367 : 0) +
    D -
    ((d - weekStart + 7) % 7) +
    6 -
    minimalDays;
  if (day < 0) day += daysInMonth(y - 1, 1) + 337;
  else if (day >= days) day -= days;
  return Math.floor(day / 7) + 1;
};
const weekOfInt = (y, M, D, d, weekStart, minimalDays) => {
  const days = daysInMonthInt(y, 1) + 337;
  let day =
    (((367 * M + 5) / 12) | 0) +
    (M > 1 ? days - 367 : 0) +
    D -
    ((d - weekStart + 7) % 7) +
    6 -
    minimalDays;
  if (day < 0) day += daysInMonthInt(y - 1, 1) + 337;
  else if (day >= days) day -= days;
  return ((day / 7) | 0) + 1;
};

const cases = {
  "field read (baseline)": compile("$.f[2]", { f: [...fields] }),
  "utcOffset: -Math.round(-s / 900) * 15 + 0": compile("-Math.round(-$.f[8] / 900) * 15 + 0", {
    f: [...fields],
  }),
  "utcOffset: integer floor division": compile(
    "(((450 - $.f[8]) / 900 - ((450 - $.f[8]) % 900 < 0)) | 0) * -15 | 0",
    { f: [...fields] }
  ),
  "(y + M / 12) % 4 (a double)": compile("($.f[0] + $.f[1] / 12) % 4", { f: [...fields] }),
  "(y + M / 12) * 4 (same, no %)": compile("($.f[0] + $.f[1] / 12) * 4", { f: [...fields] }),
  "q: Math.floor(M / 3) + 1": compile("Math.floor($.f[1] / 3) + 1", { f: [...fields] }),
  "q: ((M / 3) | 0) + 1": compile("(($.f[1] / 3) | 0) + 1", { f: [...fields] }),
  "Math.floor(M / 12)": compile("Math.floor($.f[1] / 12)", { f: [...fields] }),
  "daysInMonth (src)": compile("$.g($.f[0], $.f[1])", { f: [...fields], g: daysInMonth }),
  "daysInMonth (integer)": compile("$.g($.f[0], $.f[1])", { f: [...fields], g: daysInMonthInt }),
  "weekOf (src)": compile("$.g($.f[0], $.f[1], $.f[2], $.f[7], 1, 4)", {
    f: [...fields],
    g: weekOf,
  }),
  "weekOf (integer)": compile("$.g($.f[0], $.f[1], $.f[2], $.f[7], 1, 4)", {
    f: [...fields],
    g: weekOfInt,
  }),
};

const date = new Date(2024, 4, 15, 10, 20, 30, 40);
const yugaDate = yuga(date);
const luxonDate = DateTime.fromJSDate(date);

Object.assign(cases, {
  "yuga date()": compile("$.date()", yugaDate),
  "yuga utcOffset()": compile("$.utcOffset()", yugaDate),
  "yuga week()": compile("$.week()", yugaDate),
  "yuga daysInMonth()": compile("$.daysInMonth()", yugaDate),
  "yuga quarter()": compile("$.quarter()", yugaDate),
  "yuga year() + month() + date()": compile("$.year() + $.month() + $.date()", yugaDate),
  "luxon day": compile("$.day", luxonDate),
  "luxon offset": compile("$.offset", luxonDate),
  "luxon weekNumber": compile("$.weekNumber", luxonDate),
  "luxon daysInMonth": compile("$.daysInMonth", luxonDate),
  "luxon year + month + day": compile("$.year + $.month + $.day", luxonDate),
});

// NOTE: The same method through three compiled copies: copies that disagree point to code layout.
for (const name of ["date", "utcOffset", "week", "daysInMonth", "quarter"])
  for (const copy of [1, 2, 3])
    cases[`yuga ${name}() copy ${copy}`] = compile(`$.${name}()`, yugaDate);

// NOTE: yuga's path rebuilt step by step, a step that costs more on x64 than on arm64 stands out.
const cascade = (instance) => ((instance.$c = [...fields]), instance);
class Steps {
  constructor() {
    this.$c = undefined;
    this.$e = +date;
  }
  get M() {
    return (this.$c ?? cascade(this).$c)[1];
  }
  get q() {
    return Math.floor((this.$c ?? cascade(this).$c)[1] / 3) + 1;
  }
  plainQInt() {
    return ((this.$c[1] / 3) | 0) + 1;
  }
  offsetInt() {
    const values = this.$c ?? cascade(this).$c;
    const shifted = 450 - values[8];
    return (((shifted / 900 - (shifted % 900 < 0)) | 0) * -15) | 0;
  }
  daysInMonthSrc() {
    const values = this.$c ?? cascade(this).$c;
    return daysInMonth(values[0], values[1]);
  }
  daysInMonthInt() {
    const values = this.$c ?? cascade(this).$c;
    return daysInMonthInt(values[0], values[1]);
  }
  weekSrc() {
    const values = this.$c ?? cascade(this).$c;
    return weekOf(values[0], values[1], values[2], values[7], 1, 4);
  }
  weekInt() {
    const values = this.$c ?? cascade(this).$c;
    return weekOfInt(values[0], values[1], values[2], values[7], 1, 4);
  }
  plainQ() {
    return Math.floor(this.$c[1] / 3) + 1;
  }
  qThroughGetter() {
    return Math.floor(this.M / 3) + 1;
  }
  offset() {
    return -Math.round(-(this.$c ?? cascade(this).$c)[8] / 900) * 15 + 0;
  }
  lazyOffset() {
    const values = this.$c ?? cascade(this).$c;
    return -Math.round(-(values[9] ??= values[8]) / 900) * 15 + 0;
  }
}
const steps = new Steps();
void steps.M;
Object.assign(cases, {
  "steps: $c[1] (method)": compile("$.plainQ()", steps),
  "steps: ($c ?? cascade)[1] (getter q)": compile("$.q", steps),
  "steps: through getter M": compile("$.qThroughGetter()", steps),
  "steps: q integer": compile("$.plainQInt()", steps),
  "steps: offset from [8]": compile("$.offset()", steps),
  "steps: offset integer": compile("$.offsetInt()", steps),
  "steps: daysInMonth (src)": compile("$.daysInMonthSrc()", steps),
  "steps: daysInMonth (integer)": compile("$.daysInMonthInt()", steps),
  "steps: week (src)": compile("$.weekSrc()", steps),
  "steps: week (integer)": compile("$.weekInt()", steps),
  "steps: offset from a lazy [9]": compile("$.lazyOffset()", steps),
});

const time = (fn) => {
  const batch = repeat(fn);
  for (let index = 0; index < 5e4; index++) batch();
  const samples = [];
  for (let round = 0; round < 15; round++) {
    const start = performance.now();
    for (let index = 0; index < 2e4; index++) batch();
    samples.push(((performance.now() - start) * 1e6) / 2e6);
  }
  return samples.toSorted((a, b) => a - b)[7];
};

for (const fn of Object.values(cases)) time(fn);
for (const [name, fn] of Object.entries(cases))
  console.log(name.padEnd(46), time(fn).toFixed(2).padStart(6), "ns/call");
