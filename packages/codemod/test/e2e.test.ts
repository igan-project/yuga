import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, test } from "vitest";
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
