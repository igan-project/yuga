import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import jscodeshift from "jscodeshift";
import { afterAll, describe, expect, test } from "vitest";
import { main } from "../src/main.ts";
import { buildModule, type Install } from "../src/module.ts";
import { localModules, upgrade } from "../src/upgrade.ts";
import { run } from "./helpers.ts";

// NOTE: The snippet is run for real, as Node.js loads it: the original against Day.js and the
// output against the built bundle (`pnpm build` first), both from a folder in the codemod's tests:
// `yugajs` is linked to the library's folder (its `dist`), `dayjs` is the codemod's own dependency.
// The `.js` of Day.js's files is what Node.js's ESM needs, the codemod reads them the same.
const folder = fileURLToPath(new URL("./.e2e/", import.meta.url));

const snippet = `
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import customParseFormat from "dayjs/plugin/customParseFormat.js";
import advancedFormat from "dayjs/plugin/advancedFormat.js";
import isBetween from "dayjs/plugin/isBetween.js";
import relativeTime from "dayjs/plugin/relativeTime.js";
import minMax from "dayjs/plugin/minMax.js";
import duration from "dayjs/plugin/duration.js";
import weekOfYear from "dayjs/plugin/weekOfYear.js";
import "dayjs/locale/fr.js";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);
dayjs.extend(advancedFormat);
dayjs.extend(isBetween);
dayjs.extend(relativeTime);
dayjs.extend(minMax);
dayjs.extend(duration);
dayjs.extend(weekOfYear);

const day = dayjs.utc("2024-05-15T10:20:30Z");
const parsed = dayjs.utc("15/05/2024 10:20", "DD/MM/YYYY HH:mm");

console.log(
  JSON.stringify({
    format: day.format("YYYY-MM-DD HH:mm:ss Do Q"),
    next: day.add(1, "month").startOf("week").toISOString(),
    parsed: parsed.valueOf(),
    zone: day.tz("Asia/Tokyo").format("YYYY-MM-DD HH:mm Z"),
    between: [day.isBetween("2024-01-01", "2024-12-31"), day.isBetween("2025-01-01", "2025-12-31")],
    max: dayjs.max(day, day.add(1, "day")).toISOString(),
    hours: dayjs.duration(90, "minutes").asHours(),
    ago: day.from(day.add(3, "day")),
    week: day.week(),
    fr: day.locale("fr").format("dddd D MMMM"),
    same: day.isSame(parsed, "day"),
  })
);
`;

// NOTE: A date as text and JSON, valid and invalid: Day.js writes UTC.
const textSnippet = `
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import duration from "dayjs/plugin/duration.js";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(duration);

const results = [];
const span = dayjs.duration(90, "minutes");
for (const input of ["2024-05-15T10:00:00Z", "not a date"]) {
  const date = dayjs(input);
  const zoned = date.tz("Asia/Tokyo");
  results.push([date.toJSON(), zoned.toJSON(), date.add(1, "day").toJSON()]);
  results.push([date.toString(), zoned.toString(), String(date), String(zoned)]);
  results.push([\`at \${date}\`, \`\${zoned} / \${date.year()}\`, "" + date, date + ""]);
  results.push([date.toLocaleString(), zoned.toLocaleString("fr", { month: "long" })]);
  results.push(JSON.stringify(date));
  results.push(JSON.stringify({ date, list: [zoned, 1], deep: { at: date.startOf("day") } }));
}
const now = dayjs.utc().startOf("year");
results.push([now.toJSON(), dayjs().startOf("day").toJSON(), JSON.stringify([now])]);
results.push(span.toJSON());

console.log(JSON.stringify(results));
`;

// NOTE: Variables set again: what is no date any more keeps its own text, a TODO leaves the rest.
const reassignedSnippet = `
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";

dayjs.extend(utc);

const results = [];
let moved = dayjs.utc("2024-05-15T10:00:00Z");
moved = moved.add(1, "day");
moved ||= dayjs.utc();
results.push([\`\${moved}\`, moved.toJSON(), moved.month(), JSON.stringify({ moved })]);
let text = dayjs.utc("2024-05-15");
text = text.format("YYYY");
results.push([\`\${text}\`, String(text), text.toString(), JSON.stringify({ text })]);
const find = () => undefined;
let gone = dayjs.utc("2024-05-15");
gone = find();
results.push(JSON.stringify({ gone }), \`\${gone}\`);

console.log(JSON.stringify(results));
`;

// NOTE: Dates out of expressions.
const expressionSnippet = `
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";

dayjs.extend(utc);

const at = dayjs.utc("2024-05-15T10:00:00Z");
const results = [];
for (const flag of [true, false]) {
  const d = flag ? at : at.add(1, "month");
  results.push([d.toString(), \`\${d}\`, d.toJSON(), d.month(), JSON.stringify(d)]);
  results.push([String(flag ? at : at.add(1, "day")), \`\${(flag, at) || d}\`, (await (d ?? at)).toString()]);
  results.push([String(d && at), \`\${flag && "no date"}\`]);
}

console.log(JSON.stringify(results));
`;

// NOTE: The dates of a list and of a function, out of literal lists (a .mjs has no types).
const listSnippet = `
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";

dayjs.extend(utc);

const at = dayjs.utc("2024-05-15T10:00:00Z");
const start = () => at.startOf("month");
const results = [String(start()), start().month()];
for (const d of [at, at.add(1, "day")]) results.push(\`\${d}\`, d.date());
results.push([at, at.add(1, "month")].map((d) => d.toString()));

console.log(JSON.stringify(results));
`;

// NOTE: Every field, read and set, over dates where the two count differently: ends of months,
// Sundays, the turn of a year and a change of the clocks.
const fieldsSnippet = `
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import isBetween from "dayjs/plugin/isBetween.js";
import timezone from "dayjs/plugin/timezone.js";
import weekOfYear from "dayjs/plugin/weekOfYear.js";
import weekYear from "dayjs/plugin/weekYear.js";
import weekday from "dayjs/plugin/weekday.js";
import isoWeek from "dayjs/plugin/isoWeek.js";
import isoWeeksInYear from "dayjs/plugin/isoWeeksInYear.js";
import isLeapYear from "dayjs/plugin/isLeapYear.js";
import dayOfYear from "dayjs/plugin/dayOfYear.js";
import quarterOfYear from "dayjs/plugin/quarterOfYear.js";
import objectSupport from "dayjs/plugin/objectSupport.js";
import arraySupport from "dayjs/plugin/arraySupport.js";
import duration from "dayjs/plugin/duration.js";

dayjs.extend(utc);
dayjs.extend(isBetween);
dayjs.extend(timezone);
dayjs.extend(weekOfYear);
dayjs.extend(weekYear);
dayjs.extend(weekday);
dayjs.extend(isoWeek);
dayjs.extend(isoWeeksInYear);
dayjs.extend(isLeapYear);
dayjs.extend(dayOfYear);
dayjs.extend(quarterOfYear);
dayjs.extend(objectSupport);
dayjs.extend(arraySupport);
dayjs.extend(duration);

const results = [];
const at = (date) => results.push(date.format("YYYY-MM-DDTHH:mm:ss.SSS Z"));
for (const text of [
  "2024-01-31T00:00:00",
  "2024-02-29T23:59:59.999",
  "2024-03-10T12:30:15.500",
  "2023-12-31T01:02:03",
  "2021-01-03T08:00:00",
  "2025-06-01T17:45:00",
]) {
  const d = dayjs(text);
  results.push([d.year(), d.month(), d.month() + 1, d.date(), d.day(), 12 - d.month()]);
  results.push([d.hour(), d.minute(), d.second(), d.millisecond(), d.quarter(), d.daysInMonth()]);
  results.push([d.dayOfYear(), d.week(), d.weekYear(), d.isoWeek(), d.isoWeekYear()]);
  results.push([d.isoWeekday(), d.weekday(), d.isoWeeksInYear(), d.utcOffset()]);
  results.push([d.get("month"), d.get("date"), d.get("day"), d.get("y"), d.get("hours")]);
  for (const value of [-1, 0, 1, 2, 7, 13, 31, 45]) {
    at(d.year(2000 + value));
    at(d.month(value));
    at(d.date(value));
    at(d.day(value));
    at(d.quarter(value));
    at(d.dayOfYear(value));
    at(d.week(value));
    at(d.isoWeek(value));
    at(d.isoWeekday(value));
    at(d.weekday(value));
    at(d.set("month", value));
    at(d.set("date", value));
    at(d.set("day", value));
  }
  at(d.month(0));
  at(d.month(11));
  at(d.date(28));
  at(d.date(31));
  at(d.hour(23));
  at(d.minute(0));
  at(d.second(59));
  at(d.millisecond(1));
  at(d.quarter(2));
  at(d.dayOfYear(60));
  at(d.isoWeekday(7));
  at(d.weekday(0));
  at(d.set("year", 2023));
  at(d.set("month", 1));
  at(d.startOf("date"));
}
at(dayjs({ year: 2024, month: 0, date: 15, hour: 3 }));
const month = 11;
at(dayjs([2024, month, 5]));
at(dayjs().year(2024).month(1).date(2).hour(3).minute(4).second(5).millisecond(6));
const span = dayjs.duration({ years: 1, months: 2, days: 3, hours: 4, minutes: 5, seconds: 6 });
results.push([span.years(), span.months(), span.days(), span.hours(), span.minutes()]);
results.push([span.seconds(), span.milliseconds()]);

const last = dayjs("2024-12-31T00:00:00");
const short = dayjs("2023-02-28T00:00:00");
at(short.date(last.date()));
at(short.dayOfYear(last.dayOfYear()));
at(short.date(dayjs("2024-01-31").date()));
at(dayjs({ year: 2024, month: 11, date: 31 }));
at(dayjs({ year: 2024, month: "3" }));
at(dayjs([2024, "3", 2]));
const nine = dayjs("2024-01-15T00:00:00");
results.push([nine.isSame({ year: 2024, month: 0, date: 15 }, "day"), nine.diff([2024, 0, 1], "day")]);
results.push([nine.isBefore({ year: 2024, month: 0 }), nine.isAfter([2024, 0])]);
results.push(nine.isBetween([2024, 0], { year: 2024, month: 1 }));
at(dayjs.tz([2024, 1, 1], "Europe/Paris"));
const parts = { year: 2024, month: 0, date: 2 };
const list = [2024, 4, 3];
at(dayjs(parts));
at(dayjs(parts));
at(dayjs(list));
at(dayjs(month > 0 ? { year: 2024, month: 1 } : [2024, 1]));
at(dayjs(month < 0 ? { year: 2024, month: 1 } : [2024, 1]));
class Held {
  span = dayjs.duration(90, "minutes");
  get minutes() {
    return this.span.minutes();
  }
}
results.push([new Held().minutes, dayjs.duration({ weeks: 3 }).weeks()]);

console.log(JSON.stringify(results));
`;

const execute = (file: string): string => {
  const result = spawnSync(process.execPath, [file], {
    encoding: "utf8",
    env: { ...process.env, TZ: "America/New_York" },
  });
  // NOTE: A locale set by a tag without its pack warns in development (#586): the migrated file has
  // no `dayjs/locale/fr` import to turn into a pack, and the engine's text is the same.
  expect(result.stderr.replace(/^yugajs: this factory has no packs for .*\n/gm, "")).toBe("");
  return result.stdout;
};

const compare = (source: string, name: string) => {
  const collect: Install[] = [];
  const { output, reports } = run(source, `${folder}${name}.mjs`, {
    module: `${folder}yuga.mjs`,
    collect,
  });
  expect(output).toBeDefined();
  expect(output).not.toMatch(/["']dayjs["'/]/);
  expect(output).toContain(`from "./yuga.mjs"`);

  mkdirSync(`${folder}node_modules`, { recursive: true });
  rmSync(`${folder}node_modules/yugajs`, { force: true });
  symlinkSync(
    fileURLToPath(new URL("../../yugajs/", import.meta.url)),
    `${folder}node_modules/yugajs`
  );
  writeFileSync(`${folder}original.mjs`, source);
  writeFileSync(`${folder}migrated.mjs`, output!);
  writeFileSync(`${folder}yuga.mjs`, buildModule(collect, `${folder}yuga.mjs`).source);

  const expected = execute(`${folder}original.mjs`);
  return { expected, actual: execute(`${folder}migrated.mjs`), reports };
};

describe("end to end", () => {
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  test("the output gives the same results as Day.js", () => {
    const { expected, actual } = compare(snippet, "snippet");
    expect(JSON.parse(expected)).toMatchObject({ hours: 1.5, week: 20 });
    expect(actual).toBe(expected);
  });

  test("a date as text and JSON is Day.js's", () => {
    const { expected, actual, reports } = compare(textSnippet, "text");
    expect(reports).toEqual([]);
    expect(JSON.parse(actual)).toEqual(JSON.parse(expected));
  });

  test("a variable set again", () => {
    const { expected, actual, reports } = compare(reassignedSnippet, "reassignedSnippet");
    expect(reports.length).toBeGreaterThan(0);
    expect(JSON.parse(actual)).toEqual(JSON.parse(expected));
  });

  test("dates out of expressions", () => {
    const { expected, actual, reports } = compare(expressionSnippet, "expressionSnippet");
    expect(reports).toEqual([]);
    expect(JSON.parse(actual)).toEqual(JSON.parse(expected));
  });

  test("dates out of lists and functions", () => {
    const { expected, actual, reports } = compare(listSnippet, "listSnippet");
    expect(reports).toEqual([]);
    expect(JSON.parse(actual)).toEqual(JSON.parse(expected));
  });

  test("fields read and set as in Day.js", () => {
    const { expected, actual, reports } = compare(fieldsSnippet, "fields");
    expect(reports).toEqual([]);
    expect(JSON.parse(actual)).toEqual(JSON.parse(expected));
  });
});

const typed = fileURLToPath(new URL("./.e2e-project/", import.meta.url));

const sample: Record<string, string> = {
  "date.ts": `
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

export type { Dayjs } from "dayjs";
export default dayjs;
`,
  "lib/index.ts": `
export { default, default as date } from "../date";
export type { Dayjs } from "../date";
`,
  "lib/all.ts": `export * from "./index";\n`,
  "main.ts": `
import d, { type Dayjs } from "./lib/index";
import { date } from "./lib/all";
import dayjs from "dayjs";

const day: Dayjs = d.utc("2024-05-15T10:20:30Z");
const other: Date = new Date(0);
const values: (Dayjs | Date)[] = [day, other];
const stamp = (value: Dayjs) => [value.toJSON(), value.toString(), \`\${value}\`, String(value), JSON.stringify({ value })];
const alias = dayjs;
const { utc, isDayjs } = dayjs;

console.log(
  JSON.stringify([
    values.map((value) => d.isDayjs(value)),
    values.map((value) => value instanceof dayjs),
    values.map((value) => !(value instanceof d)),
    day.tz("Asia/Tokyo").format("YYYY-MM-DD HH:mm Z"),
    date.utc("2024-05-15T10:20:30Z").add(1, "day").toISOString(),
    values.map((value) => alias.isDayjs(value) || value instanceof alias),
    values.map((value) => isDayjs(value)),
    utc("2024-05-15T10:20:30Z").toISOString(),
    stamp(d.utc().startOf("year")),
    d.utc("2024-05-15T10:20:30Z").toJSON(),
    JSON.stringify({ day, list: [d.utc("2024-05-15").toJSON()], text: \`\${day} \${d.utc().startOf("year").toString()}\` }),
  ])
);
import "./view";
`,
  // NOTE: As a React component reads its dates: props taken apart, hooks, lists.
  "view.ts": `
import d from "./date";
import type { Dayjs } from "./lib/index";

interface Props {
  created: Dayjs;
  rows: { at: Dayjs }[];
  days: Dayjs[];
}
function useState<T>(initial: T): [T, (next: (previous: T) => T) => void] {
  let value = initial;
  return [value, (next) => void (value = next(value))];
}
function useRef<T>(current: T): { current: T } {
  return { current };
}
function useMemo<T>(make: () => T): T {
  return make();
}

const View = ({ created, rows, days: list }: Props) => {
  const [selected, setSelected] = useState<Dayjs>(created);
  setSelected((previous) => previous.add(1, "day"));
  const anchor = useRef(d.utc().startOf("month"));
  const end = useMemo(() => d.utc().endOf("year"));
  return [
    \`\${created}\`,
    String(selected),
    \`\${anchor.current}\`,
    end.toString(),
    rows.map(({ at }) => \`\${at}\`),
    list.slice().map((each) => each.toJSON()),
    [...list].map((each) => String(each)),
    JSON.stringify({ created }),
  ];
};

const at = d.utc().startOf("year");
console.log(JSON.stringify(View({ created: at, rows: [{ at }], days: [at] })));
`,
};

/**
 * Runs a command, its output shown when it fails.
 */
const sh = (command: string, args: string[], cwd: string): string => {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, TZ: "America/New_York" },
  });
  expect({
    status: result.status,
    out: result.status === 0 ? "" : result.stdout + result.stderr,
  }).toEqual({ status: 0, out: "" });
  return result.stdout;
};

/**
 * The type errors of a migrated project, each as `file(line): what`. The one kind the codemod
 * leaves is a date that may be invalid: any other error stays as TypeScript printed it, so that no
 * expected list matches it. The output is written all the same.
 */
const typeErrors = (root: string): string[] => {
  const compiler = fileURLToPath(new URL("../node_modules/typescript/bin/tsc", import.meta.url));
  const { status, stdout } = spawnSync(
    process.execPath,
    [compiler, "-p", ".", "--pretty", "false"],
    {
      cwd: root,
      encoding: "utf8",
    }
  );
  const errors = stdout
    .split("\n")
    .filter((line) => line !== "" && !line.startsWith(" "))
    .map((line) => {
      const [, file, at, message] = /^(.+?)\((\d+),\d+\): error (.*)$/.exec(line) ?? [];
      const missing = /^TS2339: Property '(\w+)' does not exist on type 'Unchecked</.exec(
        message ?? ""
      );
      if (missing) {
        return `${file}(${at}): ${missing[1]}`;
      }
      return /^TS2322: Type 'Unchecked<.*' is not assignable to type /.test(message ?? "")
        ? `${file}(${at}): assignment`
        : line;
    });
  expect(status === 0).toBe(errors.length === 0);
  return errors;
};

/**
 * Writes the sample to `folder`, compiles it in strict mode and runs it.
 */
const compileAndRun = (root: string, errors: string[] = []): string => {
  writeFileSync(`${root}package.json`, `{ "type": "commonjs" }`);
  writeFileSync(
    `${root}tsconfig.json`,
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noUnusedLocals: true,
        target: "es2022",
        module: "commonjs",
        moduleResolution: "bundler",
        esModuleInterop: true,
        types: [],
        rootDir: ".",
        outDir: "out",
      },
      include: ["**/*.ts"],
      exclude: ["out", "node_modules"],
    })
  );
  expect(typeErrors(root)).toEqual(errors);
  return sh(process.execPath, ["out/main.js"], root);
};

const writeSample = (root: string): void => {
  for (const [path, text] of Object.entries(sample)) {
    mkdirSync(dirname(`${root}${path}`), { recursive: true });
    writeFileSync(`${root}${path}`, text);
  }
};

describe("end to end, a TypeScript project with wrappers", () => {
  afterAll(() => rmSync(typed, { recursive: true, force: true }));

  test("compiles in strict mode against the packed yugajs and runs as with Day.js", async () => {
    const [original, migrated] = [`${typed}original/`, `${typed}migrated/`];
    writeSample(original);
    writeSample(migrated);
    const expected = compileAndRun(original);

    expect(await main([migrated], () => {})).toBe(0);
    sh(
      "pnpm",
      ["pack", "--pack-destination", typed],
      fileURLToPath(new URL("../../yugajs/", import.meta.url))
    );
    const tarball = readdirSync(typed).find((name) => name.endsWith(".tgz"))!;
    mkdirSync(`${migrated}node_modules/yugajs`, { recursive: true });
    sh(
      "tar",
      ["-xzf", `${typed}${tarball}`, "-C", "node_modules/yugajs", "--strip-components=1"],
      migrated
    );

    for (const path of Object.keys(sample)) {
      expect(readFileSync(`${migrated}${path}`, "utf8")).not.toMatch(/from "dayjs|TODO/);
    }
    // NOTE: The dates read from text, which the user checks.
    const errors = ["main.ts(6): assignment", "main.ts(19): add", "main.ts(22): toISOString"];
    expect(compileAndRun(migrated, errors)).toBe(expected);
  }, 60_000);
});

const spread = fileURLToPath(new URL("./.e2e-project/spread/", import.meta.url));

/**
 * A package of the sample: its `main.ts`, and what else it has.
 */
const member = (plugin: string, body: string): Record<string, string> => ({
  "main.ts": `
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import ${plugin} from "dayjs/plugin/${plugin}";

dayjs.extend(utc);
dayjs.extend(${plugin});

console.log(JSON.stringify([${body}]));
`,
});

const members: Record<string, Record<string, string>> = {
  a: member("isBetween", `dayjs.utc("2024-05-15").isBetween("2024-01-01", "2024-12-31")`),
  b: member("dayOfYear", `dayjs.utc("2024-05-15").dayOfYear()`),
  // NOTE: It has no `extend` for `dayOfYear`: in Day.js b's is global.
  c: { "main.ts": `\nimport dayjs from "dayjs";\n\nexport const day = dayjs().dayOfYear();\n` },
};

// NOTE: The dates read from text, which the user checks. `c` reads none.
const memberErrors: Record<string, string[]> = {
  a: ["main.ts(4): isBetween"],
  b: ["main.ts(4): dayOfYear"],
};

describe("end to end, a workspace", () => {
  afterAll(() => rmSync(spread, { recursive: true, force: true }));

  test.each([
    ["two", ["a", "b"]],
    ["three", ["a", "b", "c"]],
  ])(
    "each of %s packages compiles in strict mode on its own and runs as with Day.js",
    async (count, names) => {
      const root = `${spread}${count}/`;
      const expected = new Map<string, string>();
      for (const name of names) {
        for (const [path, text] of Object.entries(members[name]!)) {
          for (const copy of [`${root}original/${name}/`, `${root}packages/${name}/`]) {
            mkdirSync(copy, { recursive: true });
            writeFileSync(`${copy}${path}`, text);
            writeFileSync(`${copy}package.json`, `{ "name": "@acme/${name}" }`);
          }
        }
        if (name !== "c") {
          expected.set(name, compileAndRun(`${root}original/${name}/`));
        }
      }
      writeFileSync(`${root}package.json`, `{ "workspaces": ["packages/*"] }`);

      expect(await main([`${root}packages`], () => {})).toBe(0);

      const library = fileURLToPath(new URL("../../yugajs/", import.meta.url));
      sh("pnpm", ["pack", "--pack-destination", root], library);
      const tarball = readdirSync(root).find((file) => file.endsWith(".tgz"))!;
      for (const name of names) {
        // NOTE: Alone: nothing of the other packages is beside it.
        const alone = `${root}alone/${name}/`;
        cpSync(`${root}packages/${name}`, alone, { recursive: true });
        mkdirSync(`${alone}node_modules/yugajs`, { recursive: true });
        const unpack = ["-xzf", `${root}${tarball}`, "-C", "node_modules/yugajs"];
        sh("tar", [...unpack, "--strip-components=1"], alone);
        const output = compileAndRun(alone, memberErrors[name]);
        expect(output).toBe(expected.get(name) ?? "");
      }
    },
    120_000
  );
});

const resolved = fileURLToPath(new URL("./.e2e-project/resolved/", import.meta.url));

const nodenext: Record<string, string> = {
  "package.json": `{ "name": "@acme/node", "type": "module" }`,
  "tsconfig.json": `{ "compilerOptions": { "strict": true, "module": "nodenext", "types": [], "rootDir": "src", "outDir": "out" }, "include": ["src"] }`,
  "src/main.ts": `import dayjs from "dayjs";\n\nconsole.log(dayjs("2024-05-15").add(1, "day").format("YYYY-MM-DD"));\n`,
};
const bundler: Record<string, string> = {
  "package.json": `{ "name": "@acme/web", "type": "module" }`,
  "tsconfig.json": `{ "compilerOptions": { "strict": true, "module": "esnext", "moduleResolution": "bundler", "types": [], "noEmit": true }, "include": ["src"] }`,
  "src/main.ts": nodenext["src/main.ts"]!,
};

const writeProject = (root: string, files: Record<string, string>): void => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(`${root}${path}`), { recursive: true });
    writeFileSync(`${root}${path}`, text);
  }
};

const check = (root: string, errors: string[]): void => {
  mkdirSync(`${root}node_modules`, { recursive: true });
  symlinkSync(
    fileURLToPath(new URL("../../yugajs/", import.meta.url)),
    `${root}node_modules/yugajs`
  );
  expect(typeErrors(root)).toEqual(errors);
};

describe("end to end, module resolution", () => {
  afterAll(() => rmSync(resolved, { recursive: true, force: true }));

  test.each([
    ["nodenext", { "": nodenext }],
    ["bundler", { "": bundler }],
    ["monorepo", { "packages/node/": nodenext, "packages/web/": bundler }],
  ])(
    "a %s project compiles with tsc after the codemod",
    async (name, parts) => {
      const root = `${resolved}${name}/`;
      writeProject(root, {
        "package.json": `{ "type": "module", "workspaces": ["packages/*"] }`,
      });
      for (const [at, files] of Object.entries(parts)) {
        writeProject(`${root}${at}`, files);
      }
      expect(await main([root], () => {})).toBe(0);
      for (const [at, files] of Object.entries(parts)) {
        // NOTE: `add` on the date read from text, which the user checks.
        check(`${root}${at}`, ["src/main.ts(3): add"]);
        const extension = files === nodenext ? ".js" : "";
        expect(readFileSync(`${root}${at}src/main.ts`, "utf8")).toContain(
          `from "./yuga${extension}";`
        );
      }
    },
    60_000
  );

  test("the nodenext output runs as Node.js loads it", () => {
    const root = `${resolved}nodenext/`;
    expect(sh(process.execPath, ["out/main.js"], root)).toBe("2024-05-16\n");
  });
});

// NOTE: Written for yugajs 0.5: upgraded and run against the built library, it gives what 0.5.2
// gave, which `before` is (printed by it in America/New_York).
const upgradeSnippet = `
import { defineAddon, yuga as base } from "yugajs";
import { bounds, businessDays, dayOfYear, get, diff, duration, inputs, interval, isBetween, recurrence, setters, weeks } from "yugajs/addons";

const shifts = defineAddon(
  (config, Class, factory) => {
    Class.prototype.shift = function () {
      return this.M * 100 + this.D;
    };
  },
  [diff]
);

const yuga = base.with(get, dayOfYear, diff, bounds, setters, weeks, inputs, duration, interval, isBetween, recurrence, shifts, [
  businessDays,
  { workingDays: [0, 1, 2, 3, 4] },
]);

const results = [];
const at = (date) => results.push(date.toISOString());
for (const text of [
  "2024-01-31T00:00:00",
  "2024-02-29T23:59:59.999",
  "2024-03-10T12:30:15.500",
  "2023-12-31T01:02:03",
  "2021-01-03T08:00:00",
  "2025-06-01T17:45:00",
]) {
  const d = yuga(text);
  results.push([d.year(), d.month(), d.month() + 1, d.date(), d.day(), 12 - d.month()]);
  results.push([d.hour(), d.minute(), d.second(), d.millisecond(), d.quarter(), d.daysInMonth()]);
  results.push([d.week(), d.weekYear(), d.weekday(), d.isoWeek(), d.isoWeekYear(), d.isoWeekday()]);
  results.push([d.isoWeeksInYear(), d.dayOfYear(), d.utcOffset(), d.tz(), d.locale(), d.shift()]);
  at(d.year(2025));
  at(d.month(0));
  at(d.month(13));
  at(d.date(5));
  at(d.date(31));
  at(d.day(0));
  at(d.day(1));
  at(d.week(3));
  at(d.isoWeek(3));
  at(d.weekday(2));
  at(d.isoWeekday(7));
  at(d.quarter(2));
  at(d.dayOfYear(40));
  at(d.set("month", 1));
  at(d.set("date", 3));
  at(d.set("day", 3));
  results.push([d.get("month"), d.get("date"), d.get("day"), d.get("M"), d.get("d"), d.isBusinessDay()]);
  at(d.startOf("date"));
  results.push(d.isSame("2024-01-31", "date"));
}
at(yuga({ year: 2024, month: 0, date: 31 }));
at(yuga([2024, 1, 29]));
at(yuga([2024, 11]));
const span = yuga.duration({ days: 1, hours: 2, minutes: 3 });
results.push([span.days(), span.hours(), span.minutes(), span.locale()]);
const range = yuga.interval(yuga("2024-01-01"), yuga("2024-01-03T12:00"));
results.push([range.length(), range.length("day"), range.duration().days(), range.tz(), range.locale()]);
const rule = yuga.recurrence({ frequency: "daily", start: yuga("2024-01-01T09:00"), count: 3 });
results.push([rule.count(), rule.locale()]);

console.log(JSON.stringify(results));
`;

const before = [
  [2024, 0, 1, 31, 3, 12],
  [0, 0, 0, 0, 1, 31],
  [5, 2024, 3, 5, 2024, 3],
  [52, 31, -300, "America/New_York", "en", 31],
  "2025-01-31T05:00:00.000Z",
  "2024-01-31T05:00:00.000Z",
  "2025-02-28T05:00:00.000Z",
  "2024-01-05T05:00:00.000Z",
  "2024-01-31T05:00:00.000Z",
  "2024-01-28T05:00:00.000Z",
  "2024-01-29T05:00:00.000Z",
  "2024-01-17T05:00:00.000Z",
  "2024-01-17T05:00:00.000Z",
  "2024-01-30T05:00:00.000Z",
  "2024-02-04T05:00:00.000Z",
  "2024-04-30T04:00:00.000Z",
  "2024-02-09T05:00:00.000Z",
  "2024-02-29T05:00:00.000Z",
  "2024-01-03T05:00:00.000Z",
  "2024-01-31T05:00:00.000Z",
  [0, 31, 3, 0, 3, true],
  "2024-01-31T05:00:00.000Z",
  true,
  [2024, 1, 2, 29, 4, 11],
  [23, 59, 59, 999, 1, 29],
  [9, 2024, 4, 9, 2024, 4],
  [52, 60, -300, "America/New_York", "en", 129],
  "2025-03-01T04:59:59.999Z",
  "2024-01-30T04:59:59.999Z",
  "2025-03-01T04:59:59.999Z",
  "2024-02-06T04:59:59.999Z",
  "2024-03-03T04:59:59.999Z",
  "2024-02-26T04:59:59.999Z",
  "2024-02-27T04:59:59.999Z",
  "2024-01-19T04:59:59.999Z",
  "2024-01-19T04:59:59.999Z",
  "2024-02-28T04:59:59.999Z",
  "2024-03-04T04:59:59.999Z",
  "2024-05-30T03:59:59.999Z",
  "2024-02-10T04:59:59.999Z",
  "2024-03-01T04:59:59.999Z",
  "2024-02-04T04:59:59.999Z",
  "2024-02-29T04:59:59.999Z",
  [1, 29, 4, 1, 4, true],
  "2024-02-29T05:00:00.000Z",
  false,
  [2024, 2, 3, 10, 0, 10],
  [12, 30, 15, 500, 1, 31],
  [10, 2024, 0, 10, 2024, 7],
  [52, 70, -240, "America/New_York", "en", 210],
  "2025-03-10T16:30:15.500Z",
  "2024-01-10T17:30:15.500Z",
  "2025-02-10T17:30:15.500Z",
  "2024-03-05T17:30:15.500Z",
  "2024-03-31T16:30:15.500Z",
  "2024-03-10T16:30:15.500Z",
  "2024-03-11T16:30:15.500Z",
  "2024-01-21T17:30:15.500Z",
  "2024-01-21T17:30:15.500Z",
  "2024-03-12T16:30:15.500Z",
  "2024-03-10T16:30:15.500Z",
  "2024-06-10T16:30:15.500Z",
  "2024-02-09T17:30:15.500Z",
  "2024-02-10T17:30:15.500Z",
  "2024-03-03T17:30:15.500Z",
  "2024-03-13T16:30:15.500Z",
  [2, 10, 0, 2, 0, true],
  "2024-03-10T05:00:00.000Z",
  false,
  [2023, 11, 12, 31, 0, 1],
  [1, 2, 3, 0, 4, 31],
  [52, 2024, 0, 52, 2023, 7],
  [52, 365, -300, "America/New_York", "en", 1131],
  "2025-12-31T06:02:03.000Z",
  "2023-01-31T06:02:03.000Z",
  "2024-02-29T06:02:03.000Z",
  "2023-12-05T06:02:03.000Z",
  "2023-12-31T06:02:03.000Z",
  "2023-12-31T06:02:03.000Z",
  "2024-01-01T06:02:03.000Z",
  "2023-01-22T06:02:03.000Z",
  "2023-01-22T06:02:03.000Z",
  "2024-01-02T06:02:03.000Z",
  "2023-12-31T06:02:03.000Z",
  "2023-06-30T05:02:03.000Z",
  "2023-02-09T06:02:03.000Z",
  "2023-02-28T06:02:03.000Z",
  "2023-12-03T06:02:03.000Z",
  "2024-01-03T06:02:03.000Z",
  [11, 31, 0, 11, 0, true],
  "2023-12-31T05:00:00.000Z",
  false,
  [2021, 0, 1, 3, 0, 12],
  [8, 0, 0, 0, 1, 31],
  [53, 2021, 0, 53, 2020, 7],
  [52, 3, -300, "America/New_York", "en", 3],
  "2025-01-03T13:00:00.000Z",
  "2021-01-03T13:00:00.000Z",
  "2022-02-03T13:00:00.000Z",
  "2021-01-05T13:00:00.000Z",
  "2021-01-31T13:00:00.000Z",
  "2021-01-03T13:00:00.000Z",
  "2021-01-04T13:00:00.000Z",
  "2020-01-19T13:00:00.000Z",
  "2020-01-19T13:00:00.000Z",
  "2021-01-05T13:00:00.000Z",
  "2021-01-03T13:00:00.000Z",
  "2021-04-03T12:00:00.000Z",
  "2021-02-09T13:00:00.000Z",
  "2021-02-03T13:00:00.000Z",
  "2021-01-03T13:00:00.000Z",
  "2021-01-06T13:00:00.000Z",
  [0, 3, 0, 0, 0, true],
  "2021-01-03T05:00:00.000Z",
  false,
  [2025, 5, 6, 1, 0, 7],
  [17, 45, 0, 0, 2, 30],
  [22, 2025, 0, 22, 2025, 7],
  [52, 152, -240, "America/New_York", "en", 501],
  "2025-06-01T21:45:00.000Z",
  "2025-01-01T22:45:00.000Z",
  "2026-02-01T22:45:00.000Z",
  "2025-06-05T21:45:00.000Z",
  "2025-07-01T21:45:00.000Z",
  "2025-06-01T21:45:00.000Z",
  "2025-06-02T21:45:00.000Z",
  "2025-01-19T22:45:00.000Z",
  "2025-01-19T22:45:00.000Z",
  "2025-06-03T21:45:00.000Z",
  "2025-06-01T21:45:00.000Z",
  "2025-06-01T21:45:00.000Z",
  "2025-02-09T22:45:00.000Z",
  "2025-02-01T22:45:00.000Z",
  "2025-06-03T21:45:00.000Z",
  "2025-06-04T21:45:00.000Z",
  [5, 1, 0, 5, 0, true],
  "2025-06-01T04:00:00.000Z",
  false,
  "2024-01-31T05:00:00.000Z",
  "2024-02-29T05:00:00.000Z",
  "2024-12-01T05:00:00.000Z",
  [1, 2, 3, "en"],
  [216000000, 2, 0, "America/New_York", "en"],
  [3, "en"],
];

describe("the upgrade from yugajs 0.5", () => {
  test("the upgraded code gives what 0.5.2 gave", () => {
    const j = jscodeshift.withParser("tsx");
    const path = `${folder}upgrade/snippet.mjs`;
    const { output, todos } = upgrade(
      { path, source: upgradeSnippet },
      { jscodeshift: j },
      localModules(j)
    );
    expect(todos).toStrictEqual([]);
    mkdirSync(`${folder}upgrade/node_modules`, { recursive: true });
    symlinkSync(
      fileURLToPath(new URL("../../yugajs", import.meta.url)),
      `${folder}upgrade/node_modules/yugajs`,
      "dir"
    );
    writeFileSync(path, output!);
    const { stdout, stderr } = spawnSync(process.execPath, [path], {
      encoding: "utf8",
      env: { ...process.env, TZ: "America/New_York" },
    });
    expect(stderr).toBe("");
    expect(JSON.parse(stdout)).toStrictEqual(before);
  });
});
