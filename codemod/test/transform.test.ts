import { describe, expect, test } from "vitest";
import { plugins } from "../src/mapping.ts";
import { code, migrate, run } from "./helpers.ts";

const todos = (output: string): string[] =>
  output
    .split("\n")
    .filter((line) => line.includes("TODO(yuga):"))
    .map((line) => line.replace(/ https:\/\/\S+$/, "").replace(/^\s*\/\/ TODO\(yuga\): /, ""));

describe("imports", () => {
  test("default import, any local name", () => {
    expect(
      migrate(code`
import dayjs from "dayjs";

export const now = dayjs().add(1, "day").format("YYYY");
`)
    ).toBe(code`
import { yuga } from "yugajs";

export const now = yuga().add(1, "day").format("YYYY");
`);
    expect(migrate(`import d from "dayjs";\nexport const x = d.utc(d("2020"));\n`)).toBe(
      `import { yuga } from "yugajs";\nexport const x = yuga.utc(yuga("2020"));\n`
    );
  });

  test("dayjs/esm and a namespace import", () => {
    expect(migrate(`import dayjs from "dayjs/esm";\ndayjs();\n`)).toBe(
      `import { yuga } from "yugajs";\nyuga();\n`
    );
    expect(migrate(`import * as dayjs from "dayjs";\ndayjs();\n`)).toBe(
      `import { yuga } from "yugajs";\nyuga();\n`
    );
  });

  test("require", () => {
    const output = migrate(code`
const dayjs = require("dayjs");
const utc = require("dayjs/plugin/utc");
const relativeTime = require("dayjs/plugin/relativeTime");
dayjs.extend(utc);
dayjs.extend(relativeTime);
module.exports = dayjs;
`);
    expect(output.replace(/ https:\/\/\S+/, "")).toBe(code`
// TODO(yuga): yugajs is ESM only: require() needs Node 22.12+, or use import.
const base = require("yugajs").yuga;

const relativeTime = require("yugajs/addons/relative-time").relativeTime;
const yuga = base.with(relativeTime);
module.exports = yuga;
`);
  });

  test("a require among other declarators", () => {
    const output = migrate(`const fs = require("fs"), dayjs = require("dayjs");\ndayjs();\n`);
    expect(output).toContain(`const fs = require("fs");`);
    expect(output).toContain(`const yuga = require("yugajs").yuga;`);
    expect(output).toContain(`yuga();`);
    expect(output).not.toContain("dayjs");
  });

  test("keeps the comments of the removed import (a license header)", () => {
    const output = migrate(`/** License */\nimport dayjs from "dayjs";\ndayjs();\n`);
    expect(output.startsWith("/** License */\nimport { yuga }")).toBe(true);
  });

  test("shorthand properties, exports and shadowing", () => {
    expect(
      migrate(
        code`
import dayjs from "dayjs";
const o = { dayjs, x: dayjs.unix(1) };
export { dayjs };
export { dayjs as default };
function f(dayjs: number) {
  return dayjs + 1;
}
const t = <div dayjs={1}>{dayjs().format()}</div>;
`,
        "file.tsx"
      )
    ).toBe(code`
import { yuga } from "yugajs";
const o = { dayjs: yuga, x: yuga.unix(1) };
export { yuga as dayjs };
export { yuga as default };
function f(dayjs: number) {
  return dayjs + 1;
}
const t = <div dayjs={1}>{yuga().format()}</div>;
`);
  });

  test("prevBusinessDay is previousBusinessDay", () => {
    const out = migrate(`import dayjs from "dayjs";\nconst a = dayjs().prevBusinessDay();\n`);

    expect(out).toContain("yuga().previousBusinessDay()");
    expect(out).not.toContain("prevBusinessDay");
  });

  test("dayjs.isDayjs is yuga.isYuga", () => {
    expect(migrate(`import dayjs from "dayjs";\ndayjs.isDayjs(1);\n`)).toContain("yuga.isYuga(1)");
  });

  test("a name conflict keeps the local name: import { yuga as dayjs }", () => {
    expect(
      migrate(code`
import dayjs from "dayjs";
import { yuga } from "./my-yuga";
dayjs().add(1, "day");
yuga();
`)
    ).toBe(code`
import { yuga as dayjs } from "yugajs";
import { yuga } from "./my-yuga";
dayjs().add(1, "day");
yuga();
`);
  });

  test("a file already importing yuga reuses it", () => {
    const output = migrate(
      `import dayjs from "dayjs";\nimport { yuga } from "yugajs";\nyuga();\ndayjs();\n`
    );
    expect(output).not.toContain("dayjs");
    expect(output.match(/import \{ yuga \}/g)).toHaveLength(1);
  });

  test("a file without Day.js is untouched", () => {
    expect(run(`import { x } from "y";\nx();\n`).output).toBeUndefined();
    // "dayjs" in text only
    expect(run(`const text = "dayjs is great";\n`).output).toBeUndefined();
  });

  test("idempotent: the output is left as it is", () => {
    const source = code`
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import relativeTime from "dayjs/plugin/relativeTime";
import badMutable from "dayjs/plugin/badMutable";
import type { Dayjs, ConfigType } from "dayjs";
import "dayjs/locale/fr";
dayjs.extend(utc);
dayjs.extend(relativeTime);
dayjs.extend(badMutable);
dayjs.extend(custom);
export const f = (d: Dayjs, c: ConfigType) => dayjs(c).add(dayjs.duration({ weeks: 1 })).toString();
`;
    const once = migrate(source);
    expect(once).not.toBe(source);
    expect(run(once).output).toBeUndefined();
  });
});

describe("plugins", () => {
  test("core plugins: import and extend are dropped", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import isSameOrBefore from "dayjs/esm/plugin/isSameOrBefore";
import quarterOfYear from "dayjs/plugin/quarterOfYear";
import weekOfYear from "dayjs/plugin/weekOfYear";
import negativeYear from "dayjs/plugin/negativeYear";
dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isSameOrBefore);
dayjs.extend(quarterOfYear);
dayjs.extend(weekOfYear);
dayjs.extend(negativeYear);
dayjs.tz("2020-01-01", "Asia/Tokyo");
`);
    expect(output).toBe(code`
import { yuga } from "yugajs";
yuga.tz("2020-01-01", "Asia/Tokyo");
`);
  });

  test("addons: base.with, each from its own path", () => {
    const names = Object.entries(plugins).filter(([, mapping]) => mapping.kind === "addon");
    const source = [
      `import dayjs from "dayjs";`,
      ...names.map(([name]) => `import ${name} from "dayjs/plugin/${name}";`),
      ...names.map(([name]) => `dayjs.extend(${name});`),
    ].join("\n");
    const output = migrate(source);
    expect(output).not.toContain("dayjs");
    expect(output).toContain(`import { advancedFormat } from "yugajs/addons/advanced-format";`);
    expect(output).toContain(`import { inputs } from "yugajs/addons/inputs";`);
    expect(output).toContain(`import { isToday } from "yugajs/addons/is-today";`);
    expect(output).toContain(`import { weeks } from "yugajs/addons/weeks";`);
    // isToday, isTomorrow and isYesterday are one addon, so are the weeks and the inputs ones.
    expect(output.match(/yugajs\/addons\/inputs/g)).toHaveLength(1);
    expect(output.match(/yugajs\/addons\/is-today/g)).toHaveLength(1);
    expect(output.match(/yugajs\/addons\/weeks/g)).toHaveLength(1);
    expect(output).toContain("export const yuga = base.with(");
    expect(output.match(/\.with\(/g)).toHaveLength(1);
  });

  test("localeData and updateLocale are one addon", () => {
    expect(
      migrate(code`
import dayjs from "dayjs";
import duration from "dayjs/plugin/duration";
import minMax from "dayjs/plugin/minMax";
import localeData from "dayjs/plugin/localeData";
import updateLocale from "dayjs/plugin/updateLocale";
dayjs.extend(duration);
dayjs.extend(minMax);
dayjs.extend(localeData);
dayjs.extend(updateLocale);
`)
    ).toBe(code`
import { yuga as base } from "yugajs";
import { duration } from "yugajs/addons/duration";
import { minMax } from "yugajs/addons/min-max";
import { localeData } from "yugajs/addons/locale-data";
export const yuga = base.with(duration, minMax, localeData);
`);
  });

  test("consecutive extends are one `with`, in the original order", () => {
    expect(
      migrate(code`
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import minMax from "dayjs/plugin/minMax";
import customParseFormat from "dayjs/plugin/customParseFormat";
import duration from "dayjs/plugin/duration";
import isBetween from "dayjs/plugin/isBetween";
dayjs.extend(minMax);
dayjs.extend(utc);
dayjs.extend(customParseFormat);
dayjs.extend(duration);
dayjs.extend(isBetween).extend(customParseFormat);
`)
    ).toBe(code`
import { yuga as base } from "yugajs";
import { minMax } from "yugajs/addons/min-max";
import { customParseFormat } from "yugajs/addons/custom-parse-format";
import { duration } from "yugajs/addons/duration";
import { isBetween } from "yugajs/addons/is-between";
export const yuga = base.with(minMax, customParseFormat, duration, isBetween);
`);
  });

  test("extend calls in a function are rewritten too", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import isBetween from "dayjs/plugin/isBetween";
export function setup() {
  dayjs.extend(isBetween);
}
`);
    expect(output).toContain("  const yuga = base.with(isBetween);");
    expect(todos(output)[0]).toContain("local to the block");
    expect(output).toContain(`import { isBetween } from "yugajs/addons/is-between";`);
  });

  test("a plugin binding used elsewhere keeps its import and is flagged", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
dayjs.extend(utc);
console.log(utc);
`);
    expect(output).toContain(`import utc from "dayjs/plugin/utc";`);
    expect(todos(output)[0]).toContain("used outside dayjs.extend()");
  });

  test("a config is kept and flagged", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
dayjs.extend(relativeTime, { thresholds: [] });
`);
    expect(output).toContain("export const yuga = base.with(relativeTime, { thresholds: [] });");
    expect(todos(output)).toEqual([
      "check the config of relativeTime, yuga's may differ from Day.js's option.",
    ]);
  });

  test("an unsupported plugin stays as it is, with a TODO", () => {
    for (const name of ["badMutable", "devHelper", "isMoment", "pluralGetSet"]) {
      const output = migrate(code`
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import ${name} from "dayjs/plugin/${name}";
import duration from "dayjs/plugin/duration";
dayjs.extend(utc);
dayjs.extend(${name});
dayjs.extend(duration);
`);
      expect(output).toContain(`import ${name} from "dayjs/plugin/${name}";`);
      expect(output).toContain(`export const yuga = base.with(${name}, duration);`);
      expect(todos(output).length).toBeGreaterThanOrEqual(2);
    }
  });

  test("a custom or unknown plugin stays, with a TODO", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import mine from "./my-plugin";
import weirdo from "dayjs/plugin/weirdo";
dayjs.extend(mine);
dayjs.extend(weirdo);
dayjs.extend((option, Dayjs, d) => {});
`);
    expect(output).toContain(`import mine from "./my-plugin";`);
    expect(output).toContain(`import weirdo from "dayjs/plugin/weirdo";`);
    expect(output).toContain("base.with(mine, weirdo, (option, Dayjs, d) => {});");
    expect(todos(output).filter((todo) => todo.includes("custom Day.js plugin"))).toHaveLength(1);
    expect(
      todos(output).filter((todo) => todo.includes("not an official Day.js plugin"))
    ).toHaveLength(1);
  });

  test("the mapping covers every official plugin", () => {
    // https://day.js.org/docs/en/plugin/plugin
    const official = [
      "advancedFormat",
      "arraySupport",
      "badMutable",
      "bigIntSupport",
      "buddhistEra",
      "calendar",
      "customParseFormat",
      "dayOfYear",
      "devHelper",
      "duration",
      "isBetween",
      "isLeapYear",
      "isMoment",
      "isSameOrAfter",
      "isSameOrBefore",
      "isToday",
      "isTomorrow",
      "isYesterday",
      "isoWeek",
      "isoWeeksInYear",
      "localeData",
      "localizedFormat",
      "minMax",
      "negativeYear",
      "objectSupport",
      "pluralGetSet",
      "preParsePostFormat",
      "quarterOfYear",
      "relativeTime",
      "timezone",
      "toArray",
      "toObject",
      "updateLocale",
      "utc",
      "weekOfYear",
      "weekYear",
      "weekday",
    ];
    expect(Object.keys(plugins).toSorted()).toEqual(official.toSorted());
  });
});

describe("locales", () => {
  test("locale files go, the locale calls stay", () => {
    expect(
      migrate(code`
import dayjs from "dayjs";
import "dayjs/locale/fr";
import "dayjs/esm/locale/zh-cn";
require("dayjs/locale/de");
dayjs.locale("fr");
dayjs().locale("zh-cn");
`)
    ).toBe(code`
import { yuga } from "yugajs";
yuga.locale("fr");
yuga().locale("zh-cn");
`);
  });

  test("a locale object is kept and flagged", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import fr from "dayjs/locale/fr";
dayjs.locale(fr);
`);
    expect(output).toContain(`import fr from "dayjs/locale/fr";`);
    expect(todos(output)[0]).toContain("a locale object");
  });
});

describe("types", () => {
  test("named and namespace types", () => {
    expect(
      migrate(code`
import dayjs, { Dayjs, ConfigType, OpUnitType, QUnitType, ManipulateType } from "dayjs";
import type { Duration } from "dayjs/plugin/duration";
export function f(d: Dayjs, c: ConfigType, u: OpUnitType | QUnitType, m: ManipulateType, x: Duration): dayjs.Dayjs {
  const o: dayjs.ConfigType = c;
  return dayjs(o);
}
`)
    ).toBe(code`
import { yuga, type Yuga } from "yugajs";
export function f(d: Yuga, c: yuga.Parsable, u: yuga.Unit | yuga.Unit, m: yuga.Unit, x: yuga.Duration): Yuga {
  const o: yuga.Parsable = c;
  return yuga(o);
}
`);
  });

  test("only types: a type import", () => {
    expect(
      migrate(`import type { Dayjs } from "dayjs";
export let d: Dayjs;
`)
    ).toBe(
      `import type { Yuga } from "yugajs";
export let d: Yuga;
`
    );
  });

  test("an unknown type stays, with a TODO", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import type { PluginFunc, Dayjs } from "dayjs";
const p: PluginFunc = () => {};
let a: dayjs.OptionType;
let d: Dayjs;
`);
    expect(output).toContain(`import type { PluginFunc } from "dayjs";`);
    expect(output).toContain("let d: Yuga;");
    expect(todos(output)).toEqual([
      "no yuga type for PluginFunc, see yuga.Yuga.",
      "no yuga type for dayjs.OptionType, see yuga.Yuga.",
    ]);
  });

  test("a type named Yuga in the file is not shadowed", () => {
    const output = migrate(code`
import type { Dayjs } from "dayjs";
interface Yuga {}
let a: Dayjs, b: Yuga;
`);
    expect(output).toContain(`import type { Yuga as YugaYuga } from "yugajs";`);
    expect(output).toContain("let a: YugaYuga, b: Yuga;");
  });
});

const flagged = (line: string): string[] =>
  todos(
    migrate(`import dayjs from "dayjs";
${line}
`)
  ).map((todo) => todo.slice(0, 40));

describe("flags", () => {
  test("add(duration)", () => {
    expect(flagged(`dayjs().add(dayjs.duration({ weeks: 1 }));`)).toEqual([
      "add(duration) adds weeks and each part o",
    ]);
    expect(flagged(`dayjs().subtract(dayjs.duration(1, "day"));`)).toHaveLength(1);
    expect(flagged(`dayjs().add(1, "day");`)).toEqual([]);
  });

  test("toString, toISOString(true), format with q", () => {
    expect(flagged(`dayjs().toString();`)).toHaveLength(1);
    expect(flagged(`dayjs().toISOString(true);`)).toHaveLength(1);
    expect(flagged(`dayjs().toISOString();`)).toEqual([]);
    expect(flagged(`dayjs().format("YYYY q");`)).toHaveLength(1);
    expect(flagged(`dayjs().format("YYYY [q] Q");`)).toEqual([]);
    expect(flagged(`other.toString();`)).toEqual([]);
  });

  test("parsing with a format", () => {
    expect(flagged(`dayjs("1/2/2020", "D/M/YYYY");`)).toHaveLength(1);
    expect(flagged(`dayjs("2020-01-01");`)).toEqual([]);
  });

  test("time zones", () => {
    expect(flagged(`dayjs.tz.setDefault("Asia/Tokyo");`)).toHaveLength(1);
    expect(flagged(`dayjs().tz("Asia/Tokyo").isToday();`)).toHaveLength(1);
    expect(flagged(`dayjs().isToday();`)).toEqual([]);
    expect(flagged(`dayjs().offsetName();`)).toHaveLength(1);
  });

  test("durations, locale data, BigInt and internals", () => {
    expect(flagged(`dayjs.duration("-P1D");`)).toHaveLength(1);
    expect(flagged(`dayjs.duration(90, "minutes").format("HH:mm");`)).toHaveLength(1);
    expect(flagged(`dayjs.updateLocale("en", {});`)).toHaveLength(1);
    expect(flagged(`dayjs.localeData().longDateFormat("x");`)).toHaveLength(1);
    expect(flagged(`dayjs().weeks();`)).toHaveLength(1);
    expect(flagged(`dayjs(10n);`)).toHaveLength(1);
    expect(flagged(`const d = dayjs().$d;`)).toHaveLength(1);
    expect(flagged(`const d = dayjs().$L;`)).toHaveLength(1);
  });

  test("a comment is added once and the line is reported", () => {
    const { output, reports } = run(`import dayjs from "dayjs";

dayjs().toString();
`);
    expect(reports).toEqual([
      "line 3: toString() is the local string in the instance's zone, Day.js's is toUTCString().",
    ]);
    expect(output).toContain(
      "// TODO(yuga): toString() is the local string in the instance's zone, Day.js's is toUTCString(). https://yuga.igan.dev/about/dayjs-parity/#intentional-differences\nyuga().toString();"
    );
  });

  test("a comment goes before the export it belongs to", () => {
    const output = migrate(`import dayjs from "dayjs";
export const s = dayjs().toString();
`);
    expect(output).toMatch(/\n\/\/ TODO\(yuga\)[^\n]*\nexport const s/);
  });

  test("require() of an ESM-only package is flagged", () => {
    expect(
      todos(
        migrate(`const dayjs = require("dayjs");
dayjs();
`)
      )[0]
    ).toContain("ESM only");
  });
});

const stable = (source: string, path?: string): string => {
  const once = migrate(source, path);
  expect(run(once, path).output).toBeUndefined();
  return once;
};

describe("review fixes", () => {
  test("a function-scoped require is rewritten in place, its uses renamed in that scope", () => {
    const output = stable(code`
function f() {
  const dayjs = require("dayjs");
  return dayjs();
}
const g = () => {
  const d = require("dayjs");
  return d().add(1, "day");
};
`);
    expect(output).toContain(`const yuga = require("yugajs").yuga;`);
    expect(output).toContain("return yuga();");
    expect(output).toContain(`return yuga().add(1, "day");`);
    expect(output).not.toContain(`require("dayjs")`);
    expect(todos(output).filter((t) => t.includes("ESM only"))).toHaveLength(2);
  });

  test("a nested require does not rename outer uses", () => {
    const output = stable(code`
import dayjs from "dayjs";
function f() {
  const dayjs = require("dayjs");
  return dayjs();
}
dayjs();
`);
    expect(output).toContain("return yuga();");
    expect(output).toMatch(/^yuga\(\);$/m);
    expect(output).not.toContain("dayjs");
  });

  test("a namespace import: ns.default is the factory", () => {
    const output = stable(
      `import * as dayjs from "dayjs";\ndayjs.default();\nconst x = dayjs.default;\n`
    );
    expect(output).toContain("yuga();");
    expect(output).toContain("const x = yuga;");
    expect(output).not.toContain("default");
  });

  test("a namespace import with other named imports", () => {
    const output = stable(
      `import * as d2 from "dayjs";\nimport { extend } from "dayjs";\nd2.default();\nd2.other();\n`
    );
    expect(output).not.toContain("d2");
    expect(output).toContain("yuga();");
    expect(output).toContain("yuga.other();");
    expect(output).toContain(`import { extend } from "dayjs";`);
  });

  test("inline and .default plugins go through the mapping", () => {
    const output = stable(code`
import dayjs from "dayjs";
dayjs.extend(require("dayjs/plugin/utc"));
dayjs.extend(require("dayjs/esm/plugin/timezone").default);
dayjs.extend(require("dayjs/plugin/relativeTime").default);
dayjs.extend(require("dayjs/plugin/duration"));
`);
    expect(output).toContain(`import { relativeTime } from "yugajs/addons/relative-time";`);
    expect(output).toContain("export const yuga = base.with(relativeTime, duration);");
    expect(output).not.toContain("custom");
    expect(output).not.toContain("dayjs/plugin");
  });

  test("a plugin declared with require().default", () => {
    const output = stable(code`
import dayjs from "dayjs";
const rt = require("dayjs/plugin/relativeTime").default;
const utc = require("dayjs/plugin/utc");
dayjs.extend(rt);
dayjs.extend(utc);
`);
    expect(output).toContain("export const yuga = base.with(relativeTime);");
    expect(output).not.toContain('require("dayjs');
  });

  test("a mapped plugin used elsewhere says which yuga import replaces it", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import rt from "dayjs/plugin/relativeTime";
dayjs.extend(rt);
foo(rt);
`);
    expect(todos(output).join("\n")).toContain(
      `import { relativeTime } from "yugajs/addons/relative-time"`
    );
  });

  test("type references: declare module, import() types, JSDoc", () => {
    const ts = stable(code`
import dayjs from "dayjs";
type T = import("dayjs").Dayjs;
type P = import("dayjs").ConfigType;
declare module "dayjs" {
  interface Dayjs {
    foo(): string;
  }
}
dayjs();
`);
    expect(ts).toContain(`type T = import("yugajs").Yuga;`);
    expect(ts).toContain(`type P = import("yugajs").yuga.Parsable;`);
    expect(todos(ts).join("\n")).toContain(`declare module "yugajs"`);
    const js = stable(
      `import dayjs from "dayjs";\n/** @type {import("dayjs").Dayjs} */\nlet d = dayjs();\n`,
      "a.js"
    );
    expect(js).toContain(`@type {import("yugajs").Yuga}`);
  });

  test("let and var keep their kind", () => {
    const output = stable(`let dayjs = require("dayjs");\ndayjs = other;\nvar x = 1;\n`);
    expect(output).toContain(`let yuga = require("yugajs").yuga;`);
    expect(stable(`var dayjs = require("dayjs");\ndayjs();\n`)).toContain(`var yuga = require`);
  });

  test("every top-level require of dayjs is the one yuga binding", () => {
    const output = stable(`var a = require("dayjs");\nvar d2 = require("dayjs");\nd2();\na();\n`);
    expect(output).toContain(`var yuga = require("yugajs").yuga;`);
    expect(output).toContain("yuga();");
    expect(output).not.toMatch(/\b(a|d2)\b/);
    expect(output.match(/require\("yugajs"\)/g)).toHaveLength(1);
    const second = stable(
      `const a = require("dayjs");\nconst b = require("dayjs").default;\nb();\n`
    );
    expect(second).toContain(`const yuga = require("yugajs").yuga;`);
    expect(second).toContain("yuga();");
    expect(second).not.toContain("b()");
  });

  test("every dayjs import is the one yuga binding", () => {
    const output = stable(
      `import a from "dayjs";\nimport * as b from "dayjs";\nimport c from "dayjs/esm";\na();\nb.utc();\nc.unix(1);\n`
    );
    expect(output).toBe(`import { yuga } from "yugajs";\nyuga();\nyuga.utc();\nyuga.unix(1);\n`);
  });

  test("duplicate bindings with a name conflict keep the first name", () => {
    const output = stable(
      `import a from "dayjs";\nimport b from "dayjs";\nimport { yuga } from "./mine";\na();\nb();\nyuga();\n`
    );
    expect(output).toContain(`import { yuga as a } from "yugajs";`);
    expect(output).toContain("a();\na();\nyuga();");
  });
});

describe("second review", () => {
  test("a config given to a core plugin is flagged, not dropped silently", () => {
    const output = stable(code`
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
dayjs.extend(utc, { parseToLocal: true });
dayjs();
`);
    expect(output).not.toContain("extend");
    expect(todos(output).join("\n")).toContain("config of utc");
  });

  test("a side-effect plugin import", () => {
    const output = stable(code`
import dayjs from "dayjs";
import "dayjs/plugin/duration";
import "dayjs/plugin/utc";
dayjs();
`);
    expect(output).not.toContain("plugin/utc");
    expect(output).toContain(`import "dayjs/plugin/duration";`);
    expect(todos(output).join("\n")).toContain(`import { duration } from "yugajs/addons/duration"`);
  });

  test("re-exports and dynamic imports", () => {
    expect(stable(`export { default as dayjs } from "dayjs";\n`)).toBe(
      `export { yuga as dayjs } from "yugajs";\n`
    );
    const star = stable(
      `export * from "dayjs";\nexport { default as rt } from "dayjs/plugin/relativeTime";\n`
    );
    expect(todos(star)).toHaveLength(2);
    const dynamic = stable(
      `async function f() {\n  const d = await import("dayjs");\n  await import("dayjs/locale/fr");\n  await import("dayjs/plugin/utc");\n}\n`
    );
    expect(todos(dynamic)).toHaveLength(3);
    expect(dynamic).toContain(`import("dayjs")`);
  });

  test("a type import still used in heritage, implements and exports", () => {
    const output = stable(code`
import type { Dayjs, ConfigType } from "dayjs";
interface E extends Dayjs {}
class C implements Dayjs {}
export type { Dayjs };
let x: Dayjs = y as Dayjs;
let z: ConfigType;
`);
    expect(output).not.toContain(`"dayjs"`);
    expect(output).toContain("let x: Yuga = y as Yuga;");
    expect(output).toContain("interface E extends Yuga {}");
    expect(output).toContain("class C implements Yuga {}");
    expect(output).toContain("export type { Yuga as Dayjs };");
  });

  test("a type reference that can't be rewritten keeps its import and is flagged", () => {
    const output = stable(code`
import type { ConfigType } from "dayjs";
export type { ConfigType };
`);
    expect(output).toContain(`import type { ConfigType } from "dayjs";`);
    expect(todos(output).join("\n")).toContain("still used");
  });

  test("a directive comment above a removed extend is not hoisted", () => {
    const output = stable(code`
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
// @ts-expect-error
dayjs.extend(utc);
// keep me
dayjs.extend(utc);
console.log(dayjs());
`);
    expect(output).not.toContain("@ts-expect-error");
    expect(output.startsWith("import { yuga }")).toBe(true);
    expect(output).not.toContain("keep me");
  });

  test("a legacy angle-bracket assertion in a .ts file", () => {
    const source = `import dayjs from "dayjs";\nconst x = <Foo>dayjs();\n`;
    expect(migrate(source, "a.ts")).toBe(
      `import { yuga } from "yugajs";\nconst x = <Foo>yuga();\n`
    );
    expect(() =>
      migrate(`import dayjs from "dayjs";\nconst x = <div>{dayjs().format()}</div>;\n`, "a.tsx")
    ).not.toThrow();
  });

  test("a TODO of a removed last statement stays in the file", () => {
    const output = stable(code`
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
dayjs.extend(utc, { parseToLocal: true });
`);
    expect(output).toContain(`import { yuga } from "yugajs";`);
    expect(todos(output)).toEqual([
      "the config of utc was dropped, it's in yuga's core: check it by hand.",
    ]);
  });

  test("comments stay with their own statement", () => {
    const output = stable(code`
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import isToday from "dayjs/plugin/isToday";
import duration from "dayjs/plugin/duration";
// needed for the report
dayjs.extend(isToday);
// utc for storage
dayjs.extend(utc);
// @ts-expect-error typed wrong
dayjs.extend(duration);
`);
    expect(output).toContain(
      "// needed for the report\n// @ts-expect-error typed wrong\nexport const yuga = base.with(isToday, duration);"
    );
    expect(output).not.toContain("utc for storage");
  });
});
