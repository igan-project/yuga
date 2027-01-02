import jscodeshift from "jscodeshift";
import { describe, expect, test } from "vitest";
import { localModules, upgrade, type Upgraded } from "../src/upgrade.ts";

// NOTE: Every position of the library that takes a date (`yuga.Parsable`), in every form of a value
// and kind of file.
const j = jscodeshift.withParser("tsx");

const positions: Readonly<Record<string, (value: string) => string>> = {
  yuga: (v) => `yuga(${v})`,
  utc: (v) => `yuga.utc(${v})`,
  tz: (v) => `yuga.tz(${v}, "Asia/Tokyo")`,
  parseZone: (v) => `yuga.parseZone(${v})`,
  max: (v) => `yuga.max([${v}])`,
  maxOfTwo: (v) => `yuga.max(d, ${v})`,
  maxOfList: (v) => `yuga.max([d, ${v}])`,
  min: (v) => `yuga.min(${v}, d)`,
  median: (v) => `yuga.median(d, ${v})`,
  preciseDiff: (v) => `yuga.preciseDiff(d, ${v})`,
  periods: (v) => `yuga.periods(${v}, d, "week")`,
  isSame: (v) => `d.isSame(${v})`,
  isBefore: (v) => `d.isBefore(${v}, "day")`,
  isAfter: (v) => `d.isAfter(${v})`,
  isSameOrBefore: (v) => `d.isSameOrBefore(${v})`,
  isSameOrAfter: (v) => `d.isSameOrAfter(${v})`,
  isBetweenStart: (v) => `d.isBetween(${v}, d)`,
  isBetweenEnd: (v) => `d.isBetween(d, ${v})`,
  diff: (v) => `d.diff(${v}, "day")`,
  from: (v) => `d.from(${v})`,
  to: (v) => `d.to(${v})`,
  calendar: (v) => `d.calendar(${v})`,
  dateDiff: (v) => `d.preciseDiff(${v})`,
  businessDiff: (v) => `d.businessDiff(${v})`,
  intervalStart: (v) => `yuga.interval(${v}, d)`,
  intervalEnd: (v) => `yuga.interval(d, ${v})`,
  intervalOptions: (v) => `yuga.interval({ start: ${v}, end: d })`,
  contains: (v) => `span.contains(${v})`,
  intervalBefore: (v) => `span.isBefore(${v})`,
  intervalAfter: (v) => `span.isAfter(${v})`,
  withStart: (v) => `span.withStart(${v})`,
  withEnd: (v) => `span.withEnd(${v})`,
  splitAt: (v) => `span.splitAt(d, ${v})`,
  ruleStart: (v) => `yuga.recurrence({ frequency: "daily", start: ${v} })`,
  until: (v) => `yuga.recurrence({ frequency: "daily", until: ${v} })`,
  dates: (v) => `yuga.recurrence({ frequency: "daily", dates: [${v}] })`,
  exclude: (v) => `yuga.recurrence({ frequency: "daily", exclude: [${v}] })`,
  ruleWith: (v) => `rule.with({ until: ${v} })`,
  between: (v) => `rule.between(d, ${v})`,
  move: (v) => `rule.move(${v}, d)`,
  next: (v) => `rule.next(${v})`,
  previous: (v) => `rule.previous(${v})`,
  ruleContains: (v) => `rule.contains(${v})`,
  cancel: (v) => `rule.cancel(${v})`,
  iterate: (v) => `rule.iterate(${v})`,
  ruleDuration: (v) => `rule.duration(${v})`,
  holidays: (v) => `base.with([businessDays, { holidays: [${v}] }])`,
};

// NOTE: The value as it is written, and its month in 0.5's and 0.6's numbers.
const forms: Readonly<Record<string, { value: string; before?: string; converted?: string }>> = {
  object: { value: "{ year: 2024, month: 4, day: 1 }", converted: "month: 5" },
  array: { value: "[2024, 4, 1]", converted: "[2024, 5, 1]" },
  month0: { value: "[2024, 0, 1]", converted: "[2024, 1, 1]" },
  month11: { value: "{ year: 2024, month: 11 }", converted: "month: 12" },
  pastEnd: { value: "[2024, 12, 32]", converted: "[2024, 13, 32]" },
  variable: { value: "own", before: "const own = [2024, 4, 1];", converted: "[2024, 5, 1]" },
  exported: { value: "shared", before: "export const shared = [2024, 4, 1];" },
};

const kinds = { old: "d.year();", new: "d.year;", mixed: "d.year(); d.day;" };

const source = (
  line: string,
  before: string,
  kind: string
): string => `import { yuga as base } from "yugajs";
import { businessDays, inputs, interval, recurrence } from "yugajs/addons";
const yuga = base.with(inputs, interval, recurrence);
const d = yuga();
const span = yuga.interval(d, d);
const rule = yuga.recurrence({ frequency: "daily" });
${before}
${kind}
export const result = ${line};
`;

const pass = (text: string): Upgraded =>
  upgrade({ path: "a.ts", source: text }, { jscodeshift: j }, localModules(j), new Set(["inputs"]));

/**
 * `"ok"`, or what the first run did wrong: a 0.5 file is converted or listed, a 0.6 file stays.
 */
const verdict = (
  kind: string,
  written: string,
  converted: string | undefined,
  { output, listed }: Upgraded
): string => {
  const text = output?.replaceAll(/\s+/g, " ");
  if (kind === "new") {
    return output === undefined ? "ok" : `a 0.6 file changed: ${text}`;
  }
  if (kind === "old" && converted !== undefined && text?.includes(converted)) {
    return "ok";
  }
  const left = output === undefined || text!.includes(written.replaceAll(/\s+/g, " "));
  const told = listed.some(({ reason }) => reason === "numbers" || reason === "input-unknown");
  return left && told ? "ok" : `neither converted nor listed (${kind}): ${text}`;
};

describe.each(Object.entries(positions))("%s", (_name, position) => {
  test.each(Object.entries(forms))("%s", (_form, { value, before = "", converted }) => {
    for (const [kind, sign] of Object.entries(kinds)) {
      const text = source(position(value), before, sign);
      const first = pass(text);
      const output = first.output ?? text;
      // NOTE: A second and a third run change nothing.
      const second = pass(output);
      const third = pass(second.output ?? output);
      expect([second.output, third.output]).toStrictEqual([undefined, undefined]);
      expect(verdict(kind, before || value, converted, first)).toBe("ok");
    }
  });
});

test.each([
  'yuga.tz({ year: 2024, month: 4 }, "Asia/Tokyo")',
  'yuga.tz([2024, 4, 1], "Asia/Tokyo")',
])("yuga.tz with a zone is yugajs's own call: %s", (line) => {
  const { output } = pass(source(line, "", "d.year();"));
  expect(output).toContain("yuga.tz(");
  expect(output).not.toContain('.tz("Asia/Tokyo")');
});

test.each([
  ["yuga.recurrence(saved)", 'import { saved } from "./rules";'],
  ["yuga.recurrence({ ...saved })", 'import { saved } from "./rules";'],
  ['yuga.recurrence({ frequency: "daily", exclude: days })', "declare const days: Date[];"],
  ["yuga.max(...days)", "declare const days: Date[];"],
  ["yuga.recurrence(options)", "export const options = { start: [2024, 0, 1] };"],
  ["base.with(inputs)([2024, 0, 1])", ""],
])("what can't be followed is listed: %s", (line, before) => {
  const { output, listed } = pass(source(line, before, "d.year();"));
  expect(output).toContain(line);
  expect(listed.map(({ reason }) => reason)).toContain("input-unknown");
});

test.each([
  ["export const a = paymentCalendar.define({ holidays: [[2024, 0, 1]] });", []],
  ["export const config = { workingDays: [0, 1] };", ["sunday"]],
  ["const parts = { date: 1 };\nexport const a = yuga.duration(parts);", ["date-key"]],
  [
    'import { defineAddon } from "yugajs";\nconst addon = { id: "a", install() {} };\nexport const a = [defineAddon(addon), yuga([2024, 0, 1])];',
    ["numbers"],
  ],
])("leaves %s", (line, reasons) => {
  const { output, todos, listed } = pass(source("1", "", line));
  expect(todos).toStrictEqual([]);
  expect(output ?? "2024, 0, 1").not.toContain("2024, 1, 1");
  expect([...new Set(listed.map(({ reason }) => reason))]).toStrictEqual(reasons);
});

test("a private field doesn't take the type of another", () => {
  const { output } = pass(
    source(
      "1",
      "",
      'd.year(); class C { #d = span; #client = api; f() { return this.#client.length("day"); } }'
    )
  );
  expect(output).toContain('this.#client.length("day")');
});

test("an optional parameter of an addon stays optional", () => {
  const { output } = pass(
    'import { defineAddon } from "yugajs";\nexport const a = defineAddon((config?: Options) => use(config));\n'
  );
  expect(output).toContain("config?: Options");
});
