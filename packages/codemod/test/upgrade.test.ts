// cspell:ignore chronology nanosecond microsecond
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import jscodeshift from "jscodeshift";
import { afterAll, describe, expect, test } from "vitest";
import { main } from "../src/main.ts";
import { localModules, upgrade, type Upgraded } from "../src/upgrade.ts";
import { code } from "./helpers.ts";

const j = jscodeshift.withParser("tsx");

const run = (source: string, path = "file.ts", addons: string[] = []): Upgraded => {
  const passes = localModules(j);
  const result = upgrade({ path, source }, { jscodeshift: j }, passes, new Set(addons));
  // NOTE: A second run changes nothing, over every source of the tests.
  if (result.output !== undefined) {
    const again = { path, source: result.output };
    expect(upgrade(again, { jscodeshift: j }, passes, new Set(addons)).output).toBeUndefined();
  }
  return result;
};

const header = code`
import { yuga, type Yuga } from "yugajs";
`;

/**
 * The body of a function of a valid date `d`, upgraded. `d.year()` shows that it is 0.5 code.
 */
const wrap = (inner: string): string => `${header}export const f = (d: Yuga) => {\n${inner}\n};\n`;

const body = (lines: string): string => {
  const { output } = run(wrap(`d.year();\n${lines}`));
  const [start, end] = wrap("d.year;\n\u0000").split("\u0000") as [string, string];
  expect(output?.startsWith(start) && output.endsWith(end)).toBe(true);
  return output!.slice(start.length, -end.length);
};

const reasonsOf = (source: string, addons?: string[]): string[] =>
  run(source, "file.ts", addons).listed.map(({ reason }) => reason);

describe("the fields of a date", () => {
  test.each([
    ["d.year()", "d.year"],
    ["d.hour()", "d.hour"],
    ["d.minute()", "d.minute"],
    ["d.second()", "d.second"],
    ["d.millisecond()", "d.millisecond"],
    ["d.microsecond()", "d.microsecond"],
    ["d.nanosecond()", "d.nanosecond"],
    ["d.quarter()", "d.quarter"],
    ["d.daysInMonth()", "d.daysInMonth"],
    ["d.dayOfYear()", "d.dayOfYear"],
    ["d.monthCode()", "d.monthCode"],
    ["d.businessDaysIntoMonth()", "d.businessDaysIntoMonth"],
    ["d.month()", "d.month - 1"],
    ["d.month() + 1", "d.month"],
    ["d.date()", "d.day"],
    ["d.day()", "d.dayOfWeek % 7"],
    ["d.isoWeekday()", "d.dayOfWeek"],
    ["d.weekday()", "d.localeDayOfWeek - 1"],
    ["d.week()", "d.weekOfYear"],
    ["d.isoWeek()", "d.weekOfYear"],
    ["d.weekYear()", "d.localeWeekYear"],
    ["d.isoWeekYear()", "d.yearOfWeek"],
    ["d.isoWeeksInYear()", 'd.set("month", 7).weeksInYear'],
    ["d.tz()", "d.timeZoneId"],
    ["d.locale()", "d.localeName"],
    ["d.chronology()", "d.calendarId"],
    ["d.utcOffset()", 'd.utcOffset(0, true).diff(d, "minute")'],
    ['d.get("date")', "d.day"],
    ['d.get("month")', "d.month - 1"],
    ['d.get("d")', "d.dayOfWeek % 7"],
    [
      "d.y + d.D + d.h + d.m + d.s + d.ms",
      "d.year + d.day + d.hour + d.minute + d.second + d.millisecond",
    ],
    ["d.M", "d.month - 1"],
    ["d.d", "d.dayOfWeek % 7"],
    ["d.q", "d.quarter"],
  ])("%s", (before, after) => {
    expect(body(`use(${before});`)).toBe(`use(${after});`);
  });

  test.each([
    ["d.year(2025)", 'd.set("year", 2025)'],
    ["d.hour(9)", 'd.set("hour", 9)'],
    ["d.month(0)", 'd.set("month", 1)'],
    ["d.date(5)", 'd.set("day", 5)'],
    ["d.day(1)", 'd.add(1 - d.dayOfWeek % 7, "day")'],
    ["d.week(3)", 'd.add((3 - d.weekOfYear) * 7, "day")'],
    ["d.dayOfYear(40)", 'd.set("dayOfYear", 40)'],
    ['d.set("month", 0)', 'd.set("month", 1)'],
    ['d.set("date", 3)', 'd.set("day", 3)'],
    ["d.set({ month: 1, date: 2 })", "d.set({ month: 2, day: 2 })"],
    ['d.startOf("date")', 'd.startOf("day")'],
    ['d.isSame(d, "D")', 'd.isSame(d, "day")'],
    ['d.add(1, "date")', 'd.add(1, "day")'],
    ['d.add(1, "day")', 'd.add(1, "day")'],
  ])("%s", (before, after) => {
    expect(body(`use(${before});`)).toBe(`use(${after});`);
  });

  test("objects and arrays, months from 1", () => {
    expect(
      body(
        "use(yuga({ year: 2024, month: 0, date: 5 }), yuga([2024, 11, 31]), yuga.utc([2024, 0]));"
      )
    ).toBe(
      "use(yuga({ year: 2024, month: 1, day: 5 }), yuga([2024, 12, 31]), yuga.utc([2024, 1]));"
    );
  });

  test("a month 0 alone shows the file is 0.5 code", () => {
    expect(run(`${header}export const a = yuga([2024, 0, 1]);\n`).output).toContain("[2024, 1, 1]");
  });

  test("the numbers of a file that shows nothing else of 0.5 are listed and left", () => {
    const source = `${header}export const a = yuga([2024, 1, 1]).set("month", 1).get("month");\n`;
    const result = run(source);
    expect(result.output).toBeUndefined();
    expect(result.listed.map(({ reason }) => reason)).toContain("numbers");
  });

  test("code written for 0.6 is left as it is", () => {
    const source = code`
import { yuga, type Yuga } from "yugajs";
export const f = (d: Yuga, n: number, u: "day") => [
  d.month,
  d.get("month"),
  d.get(u),
  d.set("month", 3),
  d.set("hour", n),
  d.set("dayOfYear", n),
  d.set({ month: 3, day: n }),
  d.toObject(),
  d.toArray(),
  yuga([2024, 5, 1]),
  yuga({ year: 2024, month: n }),
  d.startOf("day"),
];
`;
    expect(run(source).output).toBeUndefined();
  });

  test("a file with 0.6 code keeps its month numbers, its 0.5 calls are rewritten", () => {
    const source = `${header}export const f = (d: Yuga) => [d.month, d.date(), yuga([2024, 5, 1])];\n`;
    expect(run(source).output).toContain("[d.month, d.day, yuga([2024, 5, 1])]");
  });

  test("values not known to be dates are left", () => {
    const source = `${header}export const f = (d: Yuga, other: Calendar) => [d.year(), other.month(), other.date(1), z.date()];\n`;
    expect(run(source).output).toContain("[d.year, other.month(), other.date(1), z.date()]");
  });

  test("a file that doesn't import yugajs is left", () => {
    expect(
      run('import dayjs from "dayjs";\nexport const a = dayjs().month();\n').output
    ).toBeUndefined();
  });

  test("a call that can't be rewritten next to new month numbers gets a TODO", () => {
    const { output, todos } = run(
      `${header}export const f = (d: Yuga) => [d.startOf("day").day(1), yuga([2024, 0, 1])];\n`
    );
    expect(todos).toHaveLength(1);
    expect(output).toContain("// TODO(yuga): day(value) rolls over in 0.5");
    expect(output).toContain("[2024, 1, 1]");
  });

  test("a set() that now clamps gets a TODO", () => {
    const { todos } = run(`${header}export const f = (d: Yuga, n: number) => d.hour(n);\n`);
    expect(todos.map(({ message }) => message)).toStrictEqual([
      "0.5 rolls over a value of hour() out of its range, set() clamps it: check the value, or use add().",
    ]);
  });

  test("a realistic component", () => {
    const source = code`
import { yuga as base } from "yugajs";
import { format, setters, weeks } from "yugajs/addons";

const yuga = base.with(format, setters, weeks);

interface Props {
  start: ReturnType<typeof yuga>;
}

export const Header = ({ start }: Props) => {
  const first = yuga().date(1);
  const days = Array.from({ length: first.daysInMonth() }, (_, i) => first.date(i + 1));
  return <h1 title={String(first.month() + 1)}>{first.format("MMMM")} {first.year()} {days.length}</h1>;
};
`;
    const { output } = run(source, "file.tsx");
    expect(output).toContain('const first = yuga().set("day", 1);');
    expect(output).toContain("length: first.daysInMonth");
    expect(output).toContain('first.set("day", 1).add(i + 1 - 1, "day")');
    expect(output).toContain("title={String(first.month)}");
    expect(output).toContain("{first.year}");
  });
});

describe("durations, intervals and rules", () => {
  const source = code`
import { yuga as base } from "yugajs";
import { diff, duration, interval, recurrence } from "yugajs/addons";

const yuga = base.with(diff, duration, interval, recurrence);
const span = yuga.duration({ hours: 1 });
const range = yuga.interval(yuga(), yuga());
const rule = yuga.recurrence({ frequency: "daily" });
`;
  const after = (line: string): string => {
    const { output } = run(`${source}use(${line});\n`, "file.ts", ["durationFormat"]);
    return output!.slice(source.length + 4, -3);
  };

  test.each([
    ["span.years()", "span.years"],
    ["span.milliseconds()", "span.milliseconds"],
    ["span.locale()", "span.localeName"],
    ["range.length()", "range.length"],
    ['range.length("day")', 'range.end.diff(range.start, "day")'],
    ["range.duration()", "range.duration"],
    ["range.duration().hours()", "range.duration.hours"],
    ["range.tz()", "range.timeZoneId"],
    ["range.locale()", "range.localeName"],
    ["rule.count()", "rule.count"],
    ["rule.locale()", "rule.localeName"],
    ['span.toLocaleString({ style: "long" })', 'span.toLocaleString(undefined, { style: "long" })'],
  ])("%s", (before, expected) => {
    expect(after(before)).toBe(expected);
  });

  test("a locale given to toLocaleString stays first", () => {
    const line = 'use(span.toLocaleString("de"), span.toLocaleString("de", { style: "long" }));\n';
    expect(run(`${source}${line}`).output).toBeUndefined();
  });
});

describe("imports, types and options", () => {
  test("date packs and types", () => {
    const { output } = run(code`
import type { yuga, Yuga, Duration } from "yugajs";
import de from "yugajs/locale/range/de";
export type A = [yuga.RangePack, Yuga.Valid, Duration.Valid, yuga.Interval.Valid];
export { de };
`);
    expect(output).toContain('from "yugajs/locale/date/de"');
    expect(output).toContain("[yuga.DatePack, Yuga, Duration, yuga.Interval]");
  });

  test("Sunday is 7 in workingDays and in the week of periods", () => {
    const { output } = run(code`
import { yuga as base } from "yugajs";
import { businessDays, periods } from "yugajs/addons";
export const yuga = base.with(periods, [businessDays, { workingDays: [0, 1, 2, 3, 4] }]);
export const p = yuga.periods(a, b, "week", { week: 0 });
`);
    expect(output).toContain("workingDays: [7, 1, 2, 3, 4]");
    expect(output).toContain("{ week: 7 }");
  });

  test("the factory and the Yuga type of a local module are followed", () => {
    const folder = mkdtempSync(join(tmpdir(), "yuga-upgrade-"));
    writeFileSync(
      join(folder, "yuga.ts"),
      'import { yuga as base } from "yugajs";\nexport const yuga = base.with(a);\nexport type Yuga = ReturnType<typeof yuga>;\n'
    );
    writeFileSync(join(folder, "index.ts"), 'export * from "./yuga";\n');
    const { output } = run(
      'import { yuga, type Yuga } from "./index";\nexport const f = (d: Yuga) => [d.date(), yuga().date()];\n',
      join(folder, "file.ts")
    );
    expect(output).toContain("[d.day, yuga().day]");
    rmSync(folder, { recursive: true, force: true });
  });

  test("a factory under another name", () => {
    const folder = mkdtempSync(join(tmpdir(), "yuga-upgrade-"));
    writeFileSync(
      join(folder, "time.ts"),
      'import { yuga as base } from "yugajs";\nexport default base.with(a);\n'
    );
    const { output } = run(
      'import time from "./time";\nexport const a = time().date();\n',
      join(folder, "file.ts")
    );
    expect(output).toContain("time().day");
    rmSync(folder, { recursive: true, force: true });
  });

  test.each([
    'type Yuga = import("yugajs").yuga.Of<typeof yuga>["Yuga"];',
    "type Yuga = ReturnType<typeof yuga>;",
  ])("a date typed by %s", (alias) => {
    const folder = mkdtempSync(join(tmpdir(), "yuga-upgrade-"));
    writeFileSync(
      join(folder, "yuga.ts"),
      `import { yuga as base } from "yugajs";\nexport const yuga = base.with(a);\nexport ${alias}\n`
    );
    const { output } = run(
      'import type { Yuga } from "./yuga";\nexport const f = (d: Yuga) => d.date();\n',
      join(folder, "file.ts")
    );
    expect(output).toContain("=> d.day;");
    rmSync(folder, { recursive: true, force: true });
  });
});

describe("defineAddon", () => {
  test("takes an object, with the id of the type argument", () => {
    const { output } = run(code`
import { defineAddon } from "yugajs";
import { diff } from "yugajs/addons";

export const shifts = defineAddon<undefined, "shifts" | "diff">(
  (config, Class, yuga) => {
    Class.prototype.shift = function () {
      return this.hour() + yuga().month();
    };
  },
  [diff]
);
export const needs = shifts.dependencies;
`);
    expect(output).toContain('id: "shifts",');
    expect(output).toContain("requires: [diff],");
    expect(output).toMatch(/install\(\s*\{\s*Class,\s*yuga\s*\}\s*\)/);
    expect(output).toContain("this.hour + (yuga().month - 1)");
    expect(output).toContain("shifts.requires");
  });

  test("the id of the variable, a renamed parameter and an expression body", () => {
    const { output } = run(
      'import { defineAddon } from "yugajs";\nexport const isDST = defineAddon((_, __, factory) => patch(factory));\n'
    );
    expect(output).toContain('id: "isDST",');
    expect(output).toContain("yuga: factory");
    expect(output).toContain("patch(factory);");
    expect(output).not.toContain("requires");
  });

  test.each([
    "export default defineAddon((config) => {});",
    "export const a = defineAddon(install);",
    "export const a = defineAddon(function () { return arguments.length; });",
  ])("is listed when it can't be converted: %s", (line) => {
    const result = run(`import { defineAddon } from "yugajs";\n${line}\n`);
    expect(result.output).toBeUndefined();
    expect(result.listed.map(({ reason }) => reason)).toStrictEqual(["addon"]);
  });
});

const dates = (line: string): string => `${header}export const f = (d: Yuga) => ${line};\n`;

describe("what gives another result without an error", () => {
  test.each([
    ["d.toString()", "text"],
    ["d.toJSON()", "text"],
    ["String(d)", "text"],
    ["`at ${d}`", "text"],
    ["JSON.stringify({ d })", "text"],
    ['d.endOf("day")', "end-of"],
    ['d.format("ss.SSSS")', "fraction-format"],
    ['d.add(1.5, "month")', "fraction"],
    ['yuga.parseFormat("4 5 2026")', "parse-format"],
    ['yuga.interval("2024-01-01T00:00Z/2024-01-02T00:00")', "interval-text"],
    ['yuga.recurrence({ frequency: "yearly", start: d, allDay: true })', "all-day"],
    ['yuga.recurrence({ frequency: "daily", exclude: ["2027-03-16"] })', "days"],
    ['yuga.recurrence({ frequency: "daily", until: "2027-03-16" })', "days"],
    ['yuga("2026-02-30")', "no-such-date"],
    ['yuga("3/4/2026", ["M/D/YYYY", "D/M/YYYY"])', "format-list"],
    ["yuga.define({ locales: { x: { monthsShort: [] } } })", "month-names"],
    ["yuga.duration(1).toLocaleString()", "duration-text"],
  ])("lists %s", (line, reason) => {
    expect(reasonsOf(dates(line))).toStrictEqual([reason]);
  });

  test("a date given to a factory with a locale, and add() of several units", () => {
    expect(
      reasonsOf(`${header}const he = yuga.locale("he");\nexport const f = (d: Yuga) => he(d);\n`)
    ).toStrictEqual(["factory-locale"]);
    expect(reasonsOf(dates("d.add({ days: 1, months: 1 })"), ["inputs"])).toStrictEqual([
      "object-add",
    ]);
  });

  test("nothing to list", () => {
    expect(reasonsOf(dates('[d.format("SS"), d.add(1, "day"), `${d.valueOf()}`]'))).toStrictEqual(
      []
    );
  });
});

const cli = async (argv: string[]): Promise<{ code: number; text: string }> => {
  let text = "";
  const exit = await main(argv, (chunk) => (text += chunk));
  return { code: exit, text };
};

describe("the --upgrade option", () => {
  const folder = mkdtempSync(join(tmpdir(), "yuga-upgrade-cli-"));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  const project = (name: string): string => {
    const path = join(folder, name);
    mkdirSync(path);
    writeFileSync(
      join(path, "a.ts"),
      'import { yuga } from "yugajs";\nexport const a = yuga().date(1).toString();\n'
    );
    writeFileSync(join(path, "b.ts"), 'import dayjs from "dayjs";\nexport const b = dayjs();\n');
    return path;
  };

  test("upgrades the files of yugajs and nothing of Day.js's", async () => {
    const path = project("write");
    const { code: exit, text } = await cli([path, "--upgrade"]);
    expect(exit).toBe(0);
    expect(text).toContain("Changed 1 file, 1 unchanged, 0 failed.");
    expect(text).toContain("check that your factory has that addon");
    expect(text).toMatch(/toString\(\) and JSON .*\n\s+.*a\.ts:2/);
    expect(readFileSync(join(path, "a.ts"), "utf8")).toContain('yuga().set("day", 1)');
    expect(readFileSync(join(path, "b.ts"), "utf8")).toContain('from "dayjs"');
  });

  test("--dry writes nothing", async () => {
    const path = project("dry");
    const { text } = await cli([path, "--upgrade", "--dry"]);
    expect(text).toContain("Would change 1 file");
    expect(readFileSync(join(path, "a.ts"), "utf8")).toContain(".date(1)");
  });
});
