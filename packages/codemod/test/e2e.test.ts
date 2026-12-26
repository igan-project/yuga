import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, test } from "vitest";
import { main } from "../src/main.ts";
import { buildModule, type Install } from "../src/module.ts";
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

describe("end to end", () => {
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  test("the output gives the same results as Day.js", () => {
    const collect: Install[] = [];
    const { output } = run(snippet, `${folder}snippet.mjs`, {
      module: `${folder}yuga.mjs`,
      collect,
    });
    expect(output).toBeDefined();
    expect(output).not.toContain("dayjs");
    expect(output).toContain(`from "./yuga.mjs"`);

    mkdirSync(`${folder}node_modules`, { recursive: true });
    symlinkSync(
      fileURLToPath(new URL("../../yugajs/", import.meta.url)),
      `${folder}node_modules/yugajs`
    );
    writeFileSync(`${folder}original.mjs`, snippet);
    writeFileSync(`${folder}migrated.mjs`, output!);
    writeFileSync(`${folder}yuga.mjs`, buildModule(collect, `${folder}yuga.mjs`).source);

    const expected = execute(`${folder}original.mjs`);
    expect(JSON.parse(expected)).toMatchObject({ hours: 1.5, week: 20 });
    expect(execute(`${folder}migrated.mjs`)).toBe(expected);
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
  ])
);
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
 * Writes the sample to `folder`, compiles it in strict mode and runs it.
 */
const compileAndRun = (root: string): string => {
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
  const compiler = fileURLToPath(new URL("../node_modules/typescript/bin/tsc", import.meta.url));
  sh(process.execPath, [compiler, "-p", "."], root);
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
    expect(compileAndRun(migrated)).toBe(expected);
  }, 60_000);
});
