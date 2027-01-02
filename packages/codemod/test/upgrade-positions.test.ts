import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
 * `"ok"`, or what the first run did wrong. In a 0.5 file a value written in the call is rewritten
 * (with a TODO past the end), and one in a const is rewritten or listed on the call's line.
 */
const verdict = (
  kind: string,
  form: string,
  converted: string | undefined,
  line: number,
  { output, listed, todos }: Upgraded
): string => {
  const text = output?.replaceAll(/\s+/g, " ") ?? "";
  if (kind === "new") {
    return output === undefined ? "ok" : `a 0.6 file changed: ${text}`;
  }
  const here = listed.some((each) => each.line === line);
  const rewritten = kind === "old" && converted !== undefined && text.includes(converted);
  if (form === "variable" || form === "exported" || kind === "mixed") {
    return rewritten || here ? "ok" : `neither rewritten nor listed on line ${line}: ${text}`;
  }
  if (!rewritten) {
    return `not rewritten: ${text}`;
  }
  return form !== "pastEnd" || todos.length > 0 ? "ok" : "no TODO for a month past the end";
};

describe.each(Object.entries(positions))("%s", (_name, position) => {
  test.each(Object.entries(forms))("%s", (form, { value, before = "", converted }) => {
    for (const [kind, sign] of Object.entries(kinds)) {
      const text = source(position(value), before, sign);
      const first = pass(text);
      const output = first.output ?? text;
      // NOTE: A second and a third run change nothing.
      const second = pass(output);
      const third = pass(second.output ?? output);
      expect([second.output, third.output]).toStrictEqual([undefined, undefined]);
      const line = text.split("\n").findIndex((each) => each.startsWith("export const result")) + 1;
      expect(verdict(kind, form, converted, line, first)).toBe("ok");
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

// NOTE: The ways a value reaches a call.
const indirections: Readonly<Record<string, string>> = {
  member: "const T = { start: [2024, 0, 1] };\nexport const result = CALL(T.start);",
  result:
    "const make = () => ({ year: 2024, month: 3, date: 4 });\nexport const result = CALL(make());",
  parameter: "export const f = (p) =>\n  CALL(p);",
  defaulted: "export const f = (a = [2024, 0, 1]) =>\n  CALL(a);",
  destructured: "const { first } = config;\nexport const result = CALL(first);",
  loop: "for (const h of [[2024, 11, 25]])\n  CALL(h);",
  callback: "const all = [[2024, 11, 25]];\nexport const result = all.map((h) =>\n  CALL(h));",
  imported: 'import { other } from "./other";\nexport const result = CALL(other);',
  reassigned: "let later = [2024, 0, 1];\nexport const result = CALL(later);",
  wrapped: "export const result = CALL((T.start as const) satisfies object);",
};

describe.each(["yuga", "d.isSame", "yuga.utc", "span.contains", "rule.next"])("%s", (call) => {
  test.each(Object.entries(indirections))("lists a %s on its line", (_name, code) => {
    for (const sign of ["", "d.year();"]) {
      const text = source("1", "", code.replace("CALL", call))
        .replace("export const result = 1;\n", "")
        .concat(sign);
      const line = text.slice(0, text.lastIndexOf(`${call}(`)).split("\n").length;
      const { listed } = pass(text);
      expect(listed.filter((each) => each.line === line).map(({ reason }) => reason)).toContain(
        "input-unknown"
      );
    }
  });
});

test.each(["", " as const", " satisfies object"])(
  "a config const of an addon is rewritten%s",
  (wrapper) => {
    for (const use of ["base.with([businessDays, config])", "base.define(config)"]) {
      const { output } = pass(
        source(use, `const config = { holidays: [[2024, 0, 1]] }${wrapper};`, "d.year();")
      );
      expect(output).toContain("[[2024, 1, 1]]");
    }
  }
);

test("a date far from its use is listed once", () => {
  const { listed } = pass(
    source(
      "1",
      "",
      "d.year();\nexport const rows = [\n  { year: 2024, month: 3, date: 4 },\n  [2024, 0, 1],\n];"
    )
  );
  expect(listed.map(({ reason }) => reason)).toStrictEqual(["literal", "literal"]);
});

test.each(["export const a = yuga(D);", "export const a = yuga(when);"])(
  "an imported text or date is quiet: %s",
  (line) => {
    const folder = mkdtempSync(join(tmpdir(), "yuga-upgrade-"));
    writeFileSync(
      join(folder, "c.ts"),
      'export const D = "2024-01-01";\nexport const when: Date = x;\n'
    );
    const { listed } = upgrade(
      {
        path: join(folder, "a.ts"),
        source: `import { yuga } from "yugajs";\nimport { D, when } from "./c";\n${line}\n`,
      },
      { jscodeshift: j },
      localModules(j)
    );
    rmSync(folder, { recursive: true, force: true });
    expect(listed).toStrictEqual([]);
  }
);

test.each([
  ['export const f = (x, unit: "month" | "day") => x.get(unit);', "numbers"],
  ['export const f = (x) => x.set("month", 3);', "numbers"],
  ["const o = { date: 3 };\nexport const a = d.add(o);", "date-key"],
])("is listed: %s", (line, reason) => {
  expect(pass(source("1", "", `d.year();\n${line}`)).listed.map((each) => each.reason)).toContain(
    reason
  );
});
