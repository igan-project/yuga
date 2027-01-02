import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import jscodeshift from "jscodeshift";
import { describe, expect, test } from "vitest";
import { plugins } from "../src/mapping.ts";
import {
  buildModule,
  defaultModule,
  isAbsoluteSpecifier,
  specifierOf,
  type Install,
} from "../src/module.ts";
import transform, { uncheckedText } from "../src/transform.ts";
import { addonsImport, code, core, migrate, moduleOf, run } from "./helpers.ts";

const tsx = jscodeshift.withParser("tsx");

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
const yuga = require("yugajs").yuga;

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
// TODO(yuga): yuga is passed on here in a way the codemod can't follow: check where it goes, Day.js's methods and \`instanceof\` differ. https://yuga.igan.dev/about/dayjs-parity/#intentional-differences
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
import negativeYear from "dayjs/plugin/negativeYear";
dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isSameOrBefore);
dayjs.extend(quarterOfYear);
dayjs.extend(negativeYear);
dayjs.tz("2020-01-01", "Asia/Tokyo");
`);
    expect(output).toBe(code`
import { yuga } from "yugajs";
yuga.tz("2020-01-01", "Asia/Tokyo");
`);
  });

  test("weekOfYear installs weeks: week() is not in core", () => {
    const output = moduleOf([
      "file.ts",
      code`
import dayjs from "dayjs";
import weekOfYear from "dayjs/plugin/weekOfYear";
dayjs.extend(weekOfYear);
dayjs().week();
`,
    ]);

    expect(output).toContain(`base.with(${core}, weeks)`);
  });

  test("conversions come with Day.js's core: unix() is not in yuga's core", () => {
    expect(moduleOf(["file.ts", `import dayjs from "dayjs";\ndayjs().unix();\n`])).toContain(
      `base.with(${core})`
    );
    expect(core).toContain("conversions");
  });

  test("addons: base.with, each from the yugajs/addons barrel, in the module", () => {
    const names = Object.entries(plugins).filter(([, mapping]) => mapping.kind === "addon");
    const source = [
      `import dayjs from "dayjs";`,
      ...names.map(([name]) => `import ${name} from "dayjs/plugin/${name}";`),
      ...names.map(([name]) => `dayjs.extend(${name});`),
    ].join("\n");
    expect(migrate(source)).toBe(`import { yuga } from "yugajs";`);
    const output = moduleOf(["file.ts", source]);
    expect(output).not.toContain("dayjs");
    expect(output).not.toContain("yugajs/addons/");
    expect(output).toContain(`import { yuga as base } from "yugajs";`);
    // isToday, isTomorrow and isYesterday are one addon, so are the weeks and the inputs ones.
    expect(output.match(/\binputs\b/g)).toHaveLength(2);
    expect(output.match(/\bisToday\b/g)).toHaveLength(2);
    expect(output.match(/\bweeks\b/g)).toHaveLength(2);
    expect(output).toContain("export const yuga = base.with(");
    expect(output.match(/\.with\(/g)).toHaveLength(1);
  });

  test("localeData and updateLocale are one addon", () => {
    expect(
      moduleOf([
        "file.ts",
        code`
import dayjs from "dayjs";
import duration from "dayjs/plugin/duration";
import minMax from "dayjs/plugin/minMax";
import localeData from "dayjs/plugin/localeData";
import updateLocale from "dayjs/plugin/updateLocale";
dayjs.extend(duration);
dayjs.extend(minMax);
dayjs.extend(localeData);
dayjs.extend(updateLocale);
`,
      ])
    ).toBe(code`
import { yuga as base } from "yugajs";
${addonsImport("duration", "localeData", "minMax")}

export const yuga = base.with(${core}, duration, minMax, localeData);
export type Yuga = import("yugajs").yuga.Of<typeof yuga>["Yuga"];
`);
  });

  test("consecutive extends are one `with`, in the original order", () => {
    expect(
      moduleOf([
        "file.ts",
        code`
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
`,
      ])
    ).toBe(code`
import { yuga as base } from "yugajs";
${addonsImport("customParseFormat", "duration", "isBetween", "minMax")}

export const yuga = base.with(${core}, minMax, customParseFormat, duration, isBetween);
export type Yuga = import("yugajs").yuga.Of<typeof yuga>["Yuga"];
`);
  });

  test("extend calls in a function are removed, with a warning", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import isBetween from "dayjs/plugin/isBetween";
export function setup() {
  dayjs.extend(isBetween);
}
`);
    expect(output).not.toContain("dayjs.extend");
    expect(output).not.toContain("with");
    expect(todos(output)).toHaveLength(1);
    expect(todos(output)[0]).toContain("now unconditional");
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

  test("a config moves to the module and is flagged", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
dayjs.extend(relativeTime, { thresholds: [] });
`);
    expect(output).not.toContain("extend");
    expect(todos(output)).toEqual([
      "check the config of relativeTime, yuga's may differ from Day.js's option.",
    ]);
    expect(
      moduleOf([
        "file.ts",
        code`
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import duration from "dayjs/plugin/duration";
dayjs.extend(relativeTime, { thresholds: [] });
dayjs.extend(duration);
`,
      ])
    ).toContain(
      `export const yuga = base.with(${core}).with([relativeTime, { thresholds: [] }]).with(duration);`
    );
  });

  test("an unsupported plugin is flagged, the module gets a TODO", () => {
    for (const name of ["badMutable", "devHelper", "isMoment", "pluralGetSet"]) {
      const source = code`
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import ${name} from "dayjs/plugin/${name}";
import duration from "dayjs/plugin/duration";
dayjs.extend(utc);
dayjs.extend(${name});
dayjs.extend(duration);
`;
      const output = migrate(source);
      expect(output).toContain(`import ${name} from "dayjs/plugin/${name}";`);
      expect(todos(output).length).toBeGreaterThanOrEqual(2);
      const module = moduleOf(["file.ts", source]);
      expect(module).toContain(`// TODO(yuga): dayjs/plugin/${name} (file.ts:6) has no addon here`);
      expect(module).toContain(`export const yuga = base.with(${core}, duration);`);
    }
  });

  test("a custom or unknown plugin is flagged, the module gets a TODO", () => {
    const source = code`
import dayjs from "dayjs";
import mine from "./my-plugin";
import weirdo from "dayjs/plugin/weirdo";
dayjs.extend(mine);
dayjs.extend(weirdo);
dayjs.extend((option, Dayjs, d) => {});
`;
    const output = migrate(source);
    expect(output).toContain(`import mine from "./my-plugin";`);
    expect(output).toContain(`import weirdo from "dayjs/plugin/weirdo";`);
    expect(todos(output).filter((todo) => todo.includes("custom Day.js plugin"))).toHaveLength(1);
    expect(
      todos(output).filter((todo) => todo.includes("not an official Day.js plugin"))
    ).toHaveLength(1);
    const module = moduleOf(["file.ts", source]);
    expect(module).toContain("the plugin `mine` (file.ts:4)");
    expect(module).toContain("the plugin `(option, Dayjs, d) => {}` (file.ts:6)");
    expect(module).toContain(`export const yuga = base.with(${core});`);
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
    const output = migrate(code`
import dayjs from "dayjs";
import "dayjs/locale/fr";
import "dayjs/esm/locale/zh-cn";
require("dayjs/locale/de");
dayjs.locale("fr");
dayjs().locale("zh-cn");
`);
    expect(output).toContain(`const yugaLocale = yuga.locale("fr");`);
    expect(output).toContain(`yuga().locale("zh-cn");`);
    expect(output).not.toContain("dayjs/");
    expect(todos(output)).toHaveLength(1);
  });

  test("a locale registered by an object is yuga.define", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import fr from "dayjs/locale/fr";
dayjs.locale("pirate", pirate);
dayjs.locale(fr);
`);
    expect(output).toMatch(/yuga\.define\(\{\s*locales: \{\s*"pirate": pirate\s*\}\s*\}\);/);
    expect(output).toMatch(/yuga\.define\(\{\s*locales: \{\s*\[fr\.name\]: fr\s*\}\s*\}\);/);
    expect(todos(output)).toHaveLength(3);
  });

  test("a locale object on a date from the factory is define and its name", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const a = dayjs("2024-05-15").locale("pirate", pirate);
// kept
const b = dayjs().add(1, "day").locale(name, { months });
`);
    expect(output).toMatch(
      /yuga\.define\(\{\s*locales: \{\s*"pirate": pirate\s*\}\s*\}\);\s*const a/
    );
    expect(output).toContain(`const a = yuga("2024-05-15").locale("pirate");`);
    expect(output).toMatch(/\[name\]: \{\s*months\s*\}/);
    expect(output).toContain(`const b = yuga().add(1, "day").locale(name);`);
    expect(output).toContain("// kept");
    expect(todos(output)).toHaveLength(2);
  });

  test("a locale object that reads a binding the definition can not see is only flagged", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const f = (m) => dayjs().locale("x", { months: m });
const p = {}, a = dayjs().locale("y", p); // trailing
`);
    expect(output).toContain(`dayjs`.replace("dayjs", "yuga") + `().locale("x", { months: m })`);
    expect(output).not.toMatch(/^\s*yuga\.define\(/m);
    expect(todos(output)).toHaveLength(2);
  });

  test("a destructuring declarator holding a locale object does not throw", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const { x } = dayjs().locale("a", { k: 1 });
const [d] = [dayjs().locale("b", d)];
`);
    expect(output).toContain(`const { x } = yuga().locale("a");`);
    expect(output).toContain(`const [d] = [yuga().locale("b", d)];`);
    expect(todos(output)).toHaveLength(2);
  });

  test("a trailing comment stays on the statement", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const a = dayjs().locale("x", o); // trailing
`);
    expect(output).toMatch(/const a = yuga\(\)\.locale\("x"\); \/\/ trailing/);
  });

  test("an instance locale of a single object is define and the object's name", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import fr from "dayjs/locale/fr";
const a = dayjs("2024-05-15").locale({ name: "pirate", months: [] });
const b = dayjs().locale(fr);
`);
    expect(output).toMatch(
      /yuga\.define\(\{\s*locales: \{\s*"pirate": \{\s*name: "pirate",\s*months: \[\]\s*\}\s*\}\s*\}\);\s*const a/
    );
    expect(output).toContain(`const a = yuga("2024-05-15").locale("pirate");`);
    expect(output).toMatch(
      /yuga\.define\(\{\s*locales: \{\s*\[fr\.name\]: fr\s*\}\s*\}\);\s*const b/
    );
    expect(output).toContain(`const b = yuga().locale(fr.name);`);
    // NOTE: One for each rewrite and one for the import of a locale object.
    expect(todos(output)).toHaveLength(3);
  });

  test("an instance locale of a single object with a name that is not a string is only flagged", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const a = dayjs().locale({ name, months: [] });
const b = dayjs().locale({ ...base });
const c = dayjs().locale({ name() {} });
const d = dayjs().locale({ months: [] });
const e = date.locale({ name: "x" });
const f = dayjs().locale(lang);
`);
    expect(output).toContain("yuga().locale({ name, months: [] })");
    expect(output).toContain("yuga().locale({ ...base })");
    expect(output).toContain("yuga().locale({ name() {} })");
    expect(output).toContain("yuga().locale({ months: [] })");
    expect(output).toContain(`date.locale({ name: "x" })`);
    expect(output).toContain("yuga().locale(lang)");
    expect(output).not.toMatch(/^\s*yuga\.define\(/m);
    expect(todos(output)).toHaveLength(5);
  });

  test("a locale object on a receiver that is not known is only flagged", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const a = date.locale("pirate", pirate);
const b = dayjs().locale("x", make());
if (c) dayjs().locale("pirate", pirate);
`);
    expect(output).toContain(`const a = date.locale("pirate", pirate);`);
    expect(output).toContain(`const b = yuga().locale("x", make());`);
    expect(output).toMatch(/if \(c\)\s+yuga\(\)\.locale\("pirate", pirate\);/);
    expect(output).not.toMatch(/^\s*yuga\.define\(/m);
    expect(todos(output)).toHaveLength(3);
  });

  test("the time zone default is a factory, a name that is taken is skipped", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const yugaTz = 1;
dayjs.tz.setDefault("Asia/Tokyo");
dayjs.tz.setDefault();
`);
    expect(output).toContain(`const yugaTz2 = yuga.tz.default("Asia/Tokyo");`);
    expect(output).toContain(`const yugaTz3 = yuga.tz.default(null);`);
    expect(todos(output)).toHaveLength(2);
  });

  test("a locale name that is not a literal is the locale-global form", () => {
    const output = migrate(
      code`
import dayjs from "dayjs";
dayjs.locale(lang);
dayjs.locale(navigator.language);
dayjs.locale(c ? "a" : "b");
dayjs.locale(` +
        "`fr-${x}`" +
        `);
`
    );
    expect(output).toContain("const yugaLocale = yuga.locale(lang);");
    expect(output).toContain("const yugaLocale2 = yuga.locale(navigator.language);");
    expect(output).toContain(`const yugaLocale3 = yuga.locale(c ? "a" : "b");`);
    expect(output).not.toMatch(/^\s*yuga\.define\(/m);
    expect(todos(output)).toHaveLength(4);
  });

  test("an inline object or a required locale is the define form", () => {
    const output = migrate(code`
const dayjs = require("dayjs");
const de = require("dayjs/locale/de");
dayjs.locale(de);
dayjs.locale({ name: "x" });
`);
    expect(output).toMatch(/\[de\.name\]: de/);
    expect(output).toMatch(/define\(/);
    expect(output).not.toContain("yugaLocale");
  });

  test("three arguments and spreads are only flagged", () => {
    const output = migrate(code`
import dayjs from "dayjs";
dayjs.locale("x", obj, true);
dayjs.locale(...args);
dayjs.tz.setDefault(...zones);
`);
    expect(output).toContain(`yuga.locale("x", obj, true);`);
    expect(output).toContain("yuga.locale(...args);");
    expect(output).toContain("yuga.tz.default(...zones);");
    expect(output).not.toMatch(/^\s*yuga\.define\(/m);
    expect(todos(output)).toHaveLength(3);
  });

  test("an unbraced body keeps the call and gets a TODO", () => {
    const output = migrate(code`
import dayjs from "dayjs";
if (a) dayjs.locale("fr");
else dayjs.tz.setDefault();
for (;;) dayjs.tz.setDefault(undefined);
while (a) dayjs.locale(x, y);
l: dayjs.locale("de");
switch (a) { case 1: dayjs.locale("it"); }
{ dayjs.locale("es"); }
`);
    expect(output).toMatch(/if \(a\)\s+yuga\.locale\("fr"\);/);
    expect(output).toMatch(/else\s+yuga\.tz\.default\(null\);/);
    expect(output).toMatch(/for \(; ; \)\s+yuga\.tz\.default\(null\);/);
    expect(output).toMatch(/while \(a\)\s+yuga\.locale\(x, y\);/);
    expect(output).toMatch(/l:\s+yuga\.locale\("de"\);/);
    expect(output).toContain(`const yugaLocale = yuga.locale("it");`);
    expect(output).toContain(`const yugaLocale2 = yuga.locale("es");`);
    expect(output).not.toMatch(/(if \(a\)|else|for \(; ; \)|while \(a\)|l:)\s+const/);
  });

  test("setDefault outside a statement is renamed and flagged", () => {
    const output = migrate(code`
import dayjs from "dayjs";
async function f(z) {
  await dayjs.tz.setDefault(z);
  const run = () => dayjs.tz.setDefault(z);
  foo(dayjs.tz.setDefault());
  const prev = dayjs.locale("fr");
  g(dayjs.locale(lang), dayjs.locale("x", obj));
  return dayjs.locale();
}
`);
    expect(output).toContain("await yuga.tz.default(z);");
    expect(output).toContain("() => yuga.tz.default(z);");
    expect(output).toContain("foo(yuga.tz.default(null));");
    expect(output).toContain(`const prev = yuga.locale("fr");`);
    expect(output).toContain("return yuga.locale();");
    expect(output).not.toContain("setDefault");
    expect(output).not.toMatch(/^\s*yuga\.define\(/m);
    expect(todos(output)).toHaveLength(6);
  });

  test("a renamed import and a taken name", () => {
    const output = migrate(code`
import d from "dayjs";
const yugaLocale = 1;
d.locale("fr");
d.tz.setDefault("UTC");
`);
    expect(output).toContain(`const yugaLocale2 = yuga.locale("fr");`);
    expect(output).toContain(`const yugaTz = yuga.tz.default("UTC");`);
    expect(todos(output)).toHaveLength(2);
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

  test("duration of text that is not ISO 8601 is invalid (#495)", () => {
    expect(flagged(`dayjs.duration("x");`)).toEqual(['duration("text") that is not ISO 8601 is']);
    expect(flagged(`dayjs.duration("");`)).toHaveLength(1);
    expect(flagged(`dayjs.duration("PT1H");`)).toEqual([]);
    expect(flagged(`dayjs.duration("p1d");`)).toEqual([]);
    expect(flagged(`dayjs.duration(1, "day");`)).toEqual([]);
  });

  test("toString, toISOString(true), format with q", () => {
    expect(flagged(`dayjs().toString();`)).toEqual([]);
    expect(flagged(`dayjs().foo().toString();`)).toHaveLength(1);
    expect(flagged(`dayjs().toISOString(true);`)).toHaveLength(1);
    expect(flagged(`dayjs().toISOString();`)).toEqual([]);
    expect(flagged(`dayjs().format("YYYY q");`)).toHaveLength(1);
    expect(flagged(`dayjs().format("YYYY [q] [Q]");`)).toEqual([]);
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

  test("tz() of a date without a zone reads the name in yuga", () => {
    expect(flagged(`dayjs("2024-05-15").tz();`)).toHaveLength(1);
    expect(flagged(`dayjs.utc("2024-05-15").tz().format();`)).toHaveLength(1);
    expect(flagged(`dayjs().tz("Asia/Tokyo");`)).toEqual([]);
    expect(flagged(`dayjs.tz();`)).toEqual([]);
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

dayjs().toISOString(true);
`);
    expect(reports).toEqual([
      "line 3: toISOString(true) keeps the instance's offset, Day.js ignores the argument.",
    ]);
    expect(output).toContain(
      "// TODO(yuga): toISOString(true) keeps the instance's offset, Day.js ignores the argument. https://yuga.igan.dev/about/dayjs-parity/#intentional-differences\nyuga().toISOString(true);"
    );
  });

  test("a comment goes before the export it belongs to", () => {
    const output = migrate(`import dayjs from "dayjs";
export const s = dayjs().toISOString(true);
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
    expect(output).not.toContain("extend");
    expect(output).not.toContain('require("dayjs');
  });

  test("a mapped plugin used elsewhere says which yuga import replaces it", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import rt from "dayjs/plugin/relativeTime";
dayjs.extend(rt);
foo(rt);
`);
    expect(todos(output).join("\n")).toContain(`import { relativeTime } from "yugajs/addons"`);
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
    expect(todos(output).join("\n")).toContain(`import { duration } from "yugajs/addons"`);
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

  test("the comments of a removed extend go with it", () => {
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
    expect(output).not.toContain("extend");
    expect(output).not.toContain("utc for storage");
  });
});

describe("the configured module", () => {
  const source = code`
import dayjs from "dayjs";
export const now = dayjs();
`;

  test("every file imports the module, with a path relative to the file", () => {
    const module = "src/yuga.ts";
    expect(migrate(source, "src/a.ts", { module })).toBe(code`
import { yuga } from "./yuga";
export const now = yuga();
`);
    expect(migrate(source, "src/lib/deep/b.tsx", { module })).toContain(
      `import { yuga } from "../../yuga";`
    );
    expect(migrate(source, "other/c.ts", { module })).toContain(
      `import { yuga } from "../src/yuga";`
    );
  });

  test("a JavaScript module keeps its extension in the import", () => {
    expect(migrate(source, "src/a.ts", { module: "src/yuga.js" })).toContain(
      `import { yuga } from "./yuga.js";`
    );
    expect(migrate(source, "src/a.mjs", { module: "src/yuga.js" })).toContain(
      `import { yuga } from "./yuga.js";`
    );
  });

  test("a file with no extend imports the module too", () => {
    const output = migrate(source, "src/a.ts", { module: "lib/yuga.ts" });
    expect(output).toContain(`import { yuga } from "../lib/yuga";`);
    expect(output).not.toContain("dayjs");
  });

  test("a file that only uses the type after its extend is removed imports the type only", () => {
    expect(
      migrate(
        code`
import dayjs, { Dayjs } from "dayjs";
import isBetween from "dayjs/plugin/isBetween";
dayjs.extend(isBetween);
export const h = (d: Dayjs): boolean => d.isBetween("2024-01-01", "2025-01-01");
`,
        "src/a.ts",
        { module: "src/yuga.ts" }
      )
    ).toBe(
      `import type { Yuga } from "./yuga";\nexport const h = (d: Yuga): boolean => d.isBetween("2024-01-01", "2025-01-01");\n`
    );
  });

  test("Dayjs is the type of the module's factory, the other types come from yugajs", () => {
    const output = migrate(
      code`
import dayjs, { Dayjs } from "dayjs";
export const f = (d: Dayjs) => dayjs(d);
`,
      "src/a.ts",
      { module: "src/yuga.ts" }
    );
    expect(output).toContain(`import { yuga, type Yuga } from "./yuga";`);
    expect(
      migrate(`import type { Dayjs } from "dayjs";\nexport let d: Dayjs;\n`, "src/a.ts", {
        module: "src/yuga.ts",
      })
    ).toBe(`import type { Yuga } from "./yuga";\nexport let d: Yuga;\n`);
    expect(
      migrate(
        `import type { Dayjs, ConfigType } from "dayjs";\nexport let d: Dayjs, c: ConfigType;\n`,
        "src/a.ts",
        { module: "src/yuga.ts" }
      )
    ).toBe(
      `import type { Yuga } from "./yuga";\nimport type { yuga } from "yugajs";\nexport let d: Yuga, c: yuga.Parsable;\n`
    );
    expect(
      migrate(`let t: import("dayjs").Dayjs;\n`, "src/a.ts", {
        module: "src/yuga.ts",
      })
    ).toBe(`let t: import("./yuga").Yuga;\n`);
    expect(
      migrate(`/** @type {import("dayjs").Dayjs} */\nlet t;\n`, "src/a.js", {
        module: "src/yuga.js",
      })
    ).toContain(`import("./yuga.js").Yuga`);
  });

  test("require, nested require and re-exports use the module", () => {
    const module = { module: "src/yuga.ts" };
    expect(migrate(`const dayjs = require("dayjs");\ndayjs();\n`, "src/a.js", module)).toContain(
      `const yuga = require("./yuga.js").yuga;`
    );
    expect(
      migrate(
        `function f() {\n  const dayjs = require("dayjs");\n  return dayjs();\n}\n`,
        "src/a.js",
        module
      )
    ).toContain(`require("./yuga.js").yuga`);
    expect(migrate(`export { default } from "dayjs";\n`, "src/a.ts", module)).toBe(
      `export { yuga as default } from "./yuga";\n`
    );
  });

  test("the extend calls are removed and collected, in order, with where they were", () => {
    const collect: Install[] = [];
    const output = migrate(
      code`
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import weekday from "dayjs/plugin/weekday";
import relativeTime from "dayjs/plugin/relativeTime";
dayjs.extend(utc);
dayjs.extend(weekday);
dayjs.extend(relativeTime, { thresholds: [] });
`,
      "src/a.ts",
      { module: "src/yuga.ts", collect }
    );
    expect(output).not.toContain("extend");
    expect(collect).toEqual([
      { file: "src/a.ts", line: 6, conditional: false, addon: "weeks" },
      {
        file: "src/a.ts",
        line: 7,
        conditional: false,
        addon: "relativeTime",
        config: "{ thresholds: [] }",
      },
    ]);
  });

  test("an extend with no plugin is removed and installs nothing", () => {
    const collect: Install[] = [];
    const output = migrate(`import dayjs from "dayjs";\ndayjs.extend();\ndayjs();\n`, "src/a.ts", {
      module: "src/yuga.ts",
      collect,
    });
    expect(output).toBe(`import { yuga } from "./yuga";\nyuga();\n`);
    expect(collect).toEqual([]);
  });

  test("a conditional extend is collected as unconditional, with a warning", () => {
    const collect: Install[] = [];
    const output = migrate(
      code`
import dayjs from "dayjs";
import duration from "dayjs/plugin/duration";
if (process.env.NODE_ENV !== "test") {
  dayjs.extend(duration);
}
export const now = dayjs();
`,
      "src/a.ts",
      { module: "src/yuga.ts", collect }
    );
    expect(output).not.toContain("duration");
    expect(todos(output)).toEqual([
      "this extend was in a block and is now unconditional, in the configured module: check it by hand.",
    ]);
    expect(collect).toEqual([{ file: "src/a.ts", line: 4, conditional: true, addon: "duration" }]);
  });

  test("several files share one module: the installs of all, each addon once", () => {
    expect(
      moduleOf(
        [
          "src/a.ts",
          code`
import dayjs from "dayjs";
import arraySupport from "dayjs/plugin/arraySupport";
import weekday from "dayjs/plugin/weekday";
dayjs.extend(arraySupport);
dayjs.extend(weekday);
`,
        ],
        ["src/none.ts", `export const x = 1;\n`],
        [
          "src/b.ts",
          code`
import dayjs from "dayjs";
import objectSupport from "dayjs/plugin/objectSupport";
import bigIntSupport from "dayjs/plugin/bigIntSupport";
import isoWeek from "dayjs/plugin/isoWeek";
import duration from "dayjs/plugin/duration";
dayjs.extend(objectSupport).extend(bigIntSupport);
dayjs.extend(isoWeek);
dayjs.extend(duration);
`,
        ]
      )
    ).toBe(code`
import { yuga as base } from "yugajs";
${addonsImport("duration", "inputs", "weeks")}

export const yuga = base.with(${core}, inputs, weeks, duration);
export type Yuga = import("yugajs").yuga.Of<typeof yuga>["Yuga"];
`);
  });

  test("a JavaScript module has the type of its factory as a typedef", () => {
    const js = buildModule([], "/p/yuga.js").source;

    expect(js).toContain('/** @typedef {import("yugajs").yuga.Of<typeof yuga>["Yuga"]} Yuga */');
    expect(js).not.toContain("export type");
    expect(buildModule([], "/p/yuga.mts").source).toContain(
      'export type Yuga = import("yugajs").yuga.Of<typeof yuga>["Yuga"];'
    );
  });

  test("no extend at all makes a module that is the root factory", () => {
    expect(moduleOf(["src/a.ts", source])).toBe(code`
import { yuga as base } from "yugajs";
${addonsImport()}

export const yuga = base.with(${core});
export type Yuga = import("yugajs").yuga.Of<typeof yuga>["Yuga"];
`);
  });

  test("a locale switched by a tag, or a Day.js locale import, needs no extra addon (format installs locales)", () => {
    const modules = [
      `import dayjs from "dayjs";\ndayjs.locale("fr");\n`,
      `import dayjs from "dayjs";\nexport const d = dayjs().locale(\`fr\`);\n`,
      `import dayjs from "dayjs";\nimport "dayjs/locale/fr";\n`,
      `import dayjs from "dayjs";\nrequire("dayjs/locale/fr");\n`,
      `import dayjs from "dayjs";\nimport fr from "dayjs/locale/fr";\nexport const d = fr;\n`,
    ].map((input) => moduleOf(["src/a.ts", input]));

    for (const module of modules) expect(module).toContain(`base.with(${core});`);
  });

  test("a locale object or a call without a tag needs nothing either", () => {
    const module = moduleOf([
      "src/a.ts",
      `import dayjs from "dayjs";\nexport const d = dayjs().locale();\ndayjs.locale(custom);\n`,
    ]);

    expect(module).toContain(`base.with(${core});`);
  });

  test("plugins that drop Day.js's UTC Z leave a note in the module", () => {
    for (const plugin of ["advancedFormat", "buddhistEra", "localizedFormat"]) {
      const extending = `import dayjs from "dayjs";\nimport p from "dayjs/plugin/${plugin}";\ndayjs.extend(p);\n`;
      expect(moduleOf(["src/a.ts", extending])).toContain('UTC date with "+00:00"');
    }
    expect(moduleOf(["src/a.ts", `import dayjs from "dayjs";\ndayjs();\n`])).not.toContain(
      "+00:00"
    );
  });

  test("offsetName and the timezone plugin install zoneNames", () => {
    expect(
      moduleOf(["src/a.ts", `import dayjs from "dayjs";\nexport const n = dayjs().offsetName();\n`])
    ).toContain(`base.with(${core});`);
    expect(
      moduleOf([
        "src/a.ts",
        `import dayjs from "dayjs";\nimport timezone from "dayjs/plugin/timezone";\ndayjs.extend(timezone);\n`,
      ])
    ).toContain(`base.with(${core});`);
  });

  test("a diff call makes a module with the diff addon, each addon once", () => {
    const module = moduleOf([
      "src/a.ts",
      `import dayjs from "dayjs";\nexport const n = dayjs().diff(dayjs(), "day") + dayjs().diff(dayjs());\n`,
    ]);

    expect(module).toContain(addonsImport());
    expect(module).toContain(`base.with(${core});`);
  });

  test("the default module is next to the first extend, named for its language", () => {
    expect(defaultModule("/p/src/a.ts")).toBe("/p/src/yuga.ts");
    expect(defaultModule("/p/src/a.mts")).toBe("/p/src/yuga.ts");
    expect(defaultModule("/p/src/a.tsx")).toBe("/p/src/yuga.ts");
    expect(defaultModule("/p/src/a.js")).toBe("/p/src/yuga.js");
    expect(defaultModule("/p/src/a.mjs")).toBe("/p/src/yuga.js");
  });

  test("the import path is relative and always starts with a dot", () => {
    expect(specifierOf("/p/src/a.ts", "/p/src/yuga.ts")).toBe("./yuga");
    expect(specifierOf("/p/src/a/b.ts", "/p/src/yuga.ts")).toBe("../yuga");
    expect(specifierOf("/p/src/a.ts", "/p/src/lib/yuga.ts")).toBe("./lib/yuga");
    expect(specifierOf("/p/src/a.ts", "/p/src/yuga.js")).toBe("./yuga.js");
  });

  test("a config applies to its own addon, a later one of the same addon is dropped", () => {
    const installs: Install[] = [
      { file: "a.ts", line: 1, conditional: false, addon: "weeks" },
      {
        file: "a.ts",
        line: 2,
        conditional: false,
        addon: "relativeTime",
        config: "{}",
      },
      {
        file: "a.ts",
        line: 3,
        conditional: false,
        addon: "relativeTime",
        config: "{ a: 1 }",
      },
      { file: "a.ts", line: 4, conditional: false, addon: "duration" },
    ];
    expect(buildModule(installs, "/p/yuga.ts").source).toContain(
      `export const yuga = base.with(${core}, weeks).with([relativeTime, {}]).with(duration);`
    );
  });
});

const install = (line: number, addon: string, config?: string, file = "/p/src/a.ts"): Install => ({
  file,
  line,
  conditional: false,
  addon,
  ...(config === undefined ? {} : { config }),
});

describe("the module's conflicts and paths", () => {
  test("a second config of an addon is dropped with a TODO and a finding, the first is kept", () => {
    const { source, findings } = buildModule(
      [
        install(1, "relativeTime", "{ rounding: Math.floor }"),
        install(2, "relativeTime", "{\n  rounding: Math.ceil,\n}", "/p/src/lib/b.ts"),
        install(3, "relativeTime", "{ rounding: Math.floor }"),
      ],
      "/p/src/yuga.ts"
    );
    expect(source).toContain(
      `export const yuga = base.with(${core}).with([relativeTime, { rounding: Math.floor }]);`
    );
    expect(source).toContain(
      "// TODO(yuga): the config of relativeTime at lib/b.ts:2 was dropped, the module keeps the first one: `{ rounding: Math.ceil, }`\n"
    );
    expect(source.split("TODO(yuga)")).toHaveLength(2);
    expect(findings).toEqual([
      "the config of relativeTime at lib/b.ts:2 was dropped, the module keeps the first one: `{ rounding: Math.ceil, }`",
    ]);
  });

  test("a config after an install with none is dropped too, none after a config is not", () => {
    const first = buildModule(
      [install(1, "relativeTime"), install(2, "relativeTime", "{ a: 1 }")],
      "/p/src/yuga.ts"
    );
    expect(first.source).toContain(`base.with(${core}, relativeTime);`);
    expect(first.findings).toEqual([
      "the config of relativeTime at a.ts:2 was dropped, the module keeps the first one: `{ a: 1 }`",
    ]);
    const second = buildModule(
      [install(1, "relativeTime", "{ a: 1 }"), install(2, "relativeTime")],
      "/p/src/yuga.ts"
    );
    expect(second.findings).toEqual([]);
    expect(second.source).not.toContain("TODO");
  });

  test("the TODOs of the module use paths relative to the module, never absolute ones", () => {
    const collect: Install[] = [];
    run(
      `import dayjs from "dayjs";\nimport weird from "weird";\ndayjs.extend(weird, { a: 1 });\n`,
      "/p/src/deep/a.ts",
      { module: "/p/src/yuga.ts", collect }
    );
    const { source } = buildModule(collect, "/p/src/yuga.ts");
    expect(source).toContain(
      "// TODO(yuga): the plugin `weird` with the config `{ a: 1 }` (deep/a.ts:3) has no addon here, port it."
    );
    expect(source).not.toContain("/p/");
  });

  test("an unsupported plugin with a config says so in the module", () => {
    const { source } = buildModule(
      [
        {
          file: "/p/a.ts",
          line: 4,
          conditional: false,
          skipped: "dayjs/plugin/badMutable with the config `{}`",
        },
      ],
      "/p/yuga.ts"
    );
    expect(source).toContain("(a.ts:4) has no addon here");
    const collect: Install[] = [];
    run(
      `import dayjs from "dayjs";\nimport badMutable from "dayjs/plugin/badMutable";\ndayjs.extend(badMutable, { a: 1 });\n`,
      "a.ts",
      { module: "yuga.ts", collect }
    );
    expect(collect[0]?.skipped).toBe("dayjs/plugin/badMutable with the config `{ a: 1 }`");
  });

  test("a .mts module is imported as .mjs and a .cts one as .cjs", () => {
    expect(specifierOf("/p/src/a.ts", "/p/src/yuga.mts")).toBe("./yuga.mjs");
    expect(specifierOf("/p/src/a.mts", "/p/src/yuga.mts")).toBe("./yuga.mjs");
    expect(specifierOf("/p/src/a.ts", "/p/src/yuga.cts")).toBe("./yuga.cjs");
    expect(specifierOf("/p/src/a.cjs", "/p/src/lib/yuga.cts")).toBe("./lib/yuga.cjs");
  });

  test("a JavaScript importer of a .ts module imports .js, a TypeScript one no extension", () => {
    expect(specifierOf("/p/src/a.js", "/p/src/yuga.ts")).toBe("./yuga.js");
    expect(specifierOf("/p/src/a.cjs", "/p/src/yuga.ts")).toBe("./yuga.js");
    expect(specifierOf("/p/src/a.mjs", "/p/src/yuga.tsx")).toBe("./yuga.js");
    expect(specifierOf("/p/src/a.tsx", "/p/src/yuga.ts")).toBe("./yuga");
    expect(specifierOf("/p/src/a.js", "/p/src/yuga.mjs")).toBe("./yuga.mjs");
  });

  test("a path across Windows drives is absolute, with a finding", () => {
    expect(specifierOf("C:\\p\\src\\a.ts", "C:\\p\\lib\\yuga.ts")).toBe("../lib/yuga");
    expect(specifierOf("C:\\p\\src\\a.ts", "D:\\p\\yuga.ts")).toBe("D:/p/yuga");
    expect(isAbsoluteSpecifier("D:/p/yuga")).toBe(true);
    expect(isAbsoluteSpecifier("../lib/yuga")).toBe(false);
    const result = run(`import dayjs from "dayjs";\ndayjs();\n`, "C:\\p\\src\\a.ts", {
      module: "D:\\p\\yuga.ts",
    });
    expect(result.output).toContain(`from "D:/p/yuga"`);
    expect(result.reports).toEqual([expect.stringContaining("absolute path")]);
    expect(
      run(`import dayjs from "dayjs";\ndayjs();\n`, "C:\\p\\src\\a.ts", {
        module: "C:\\p\\yuga.ts",
      }).reports
    ).toEqual([]);
  });
});

describe("an extend that is not a statement of a block", () => {
  const header = code`
import dayjs from "dayjs";
import arraySupport from "dayjs/plugin/arraySupport";
import weekday from "dayjs/plugin/weekday";
`;

  test("a braceless if body is replaced by an empty block, the addon goes to the module", () => {
    const collect: Install[] = [];
    const output = migrate(
      `${header}\nif (x) dayjs.extend(arraySupport);\nelse dayjs.extend(weekday);\nexport const a = dayjs();\n`,
      "src/a.ts",
      { module: "src/yuga.ts", collect }
    );
    expect(output).not.toMatch(/(?:dayjs|yuga)\.extend/);
    expect(output).toMatch(
      /if \(x\) \/\/ TODO\(yuga\): this extend was in a block[^\n]*\n\{\} else/
    );
    expect(collect.map(({ addon, line, conditional }) => [addon, line, conditional])).toEqual([
      ["inputs", 5, true],
      ["weeks", 6, true],
    ]);
  });

  test("other braceless bodies and chains: loops, labels, a chain of two", () => {
    const collect: Install[] = [];
    const output = migrate(
      `${header}\nfor (;;) dayjs.extend(arraySupport).extend(weekday, { a: 1 });\nlabel: dayjs.extend(weekday);\n`,
      "src/a.ts",
      { module: "src/yuga.ts", collect }
    );
    expect(output).not.toMatch(/(?:dayjs|yuga)\.extend/);
    expect(output).toContain("{}");
    expect(collect.map(({ addon }) => addon)).toEqual(["inputs", "weeks", "weeks"]);
  });

  test("the comments of a braceless extend stay", () => {
    const output = migrate(
      `${header}\nif (x)\n  // keep me\n  dayjs.extend(arraySupport);\n`,
      "src/a.ts",
      { module: "src/yuga.ts" }
    );
    expect(output).toContain("// keep me");
  });

  test("a switch case, a namespace and a static block are blocks", () => {
    const collect: Install[] = [];
    const output = migrate(
      `${header}\nswitch (x) { case 1: dayjs.extend(arraySupport); }\nnamespace N { dayjs.extend(weekday); }\nclass C { static { dayjs.extend(arraySupport); } }\n`,
      "src/a.ts",
      { module: "src/yuga.ts", collect }
    );
    expect(output).not.toMatch(/(?:dayjs|yuga)\.extend/);
    expect(collect.map(({ addon, line }) => [addon, line])).toEqual([
      ["inputs", 5],
      ["weeks", 6],
      ["inputs", 7],
    ]);
  });

  test("the installs of a file keep the source order across the passes", () => {
    const collect: Install[] = [];
    migrate(
      `${header}\nif (x) dayjs.extend(weekday);\nfunction f() {\n  dayjs.extend(arraySupport);\n}\ndayjs.extend(weekday);\n`,
      "src/a.ts",
      { module: "src/yuga.ts", collect }
    );
    expect(collect.map(({ line }) => line)).toEqual([5, 7, 9]);
  });

  test("an extend in an expression stays, with a TODO that yuga has no extend", () => {
    const { output, reports } = run(
      `${header}\nx && dayjs.extend(arraySupport);\nexport const f = () => dayjs.extend(weekday).extend(arraySupport);\nexport default dayjs.extend(weekday);\n`,
      "src/a.ts",
      { module: "src/yuga.ts" }
    );
    expect(output).toContain("x && yuga.extend(arraySupport);");
    expect(output).toContain("() => yuga.extend(weekday).extend(arraySupport)");
    expect(reports.filter((report) => report.includes("yuga has no extend"))).toHaveLength(3);
    expect(output!.split("yuga has no extend")).toHaveLength(4);
  });

  test("an extend in a statement list is still removed, and a non-extend call is not flagged", () => {
    const { output, reports } = run(
      `${header}\ndayjs.extend(weekday);\nfoo.extend(weekday);\nexport const a = dayjs();\n`,
      "src/a.ts",
      { module: "src/yuga.ts" }
    );
    expect(output).toContain("foo.extend(weekday);");
    expect(output).not.toMatch(/dayjs\.extend\(weekday\);/);
    expect(reports.some((report) => report.includes("yuga has no extend"))).toBe(false);
  });
  test("locale.load and the setter of the same tag are one statement with an imported pack", () => {
    const output = migrate(code`
import dayjs from "dayjs";
async function f() {
  await dayjs.locale.load("fr");
  dayjs.locale("fr");
}
dayjs();
`);
    expect(output).toContain('import fr from "yugajs/locale/fr";');
    expect(output).toContain("const yugaLocale = yuga.locale(fr);");
    expect(output).not.toContain("await");
    expect(output).not.toContain("locale.load");
    expect(todos(output)).toHaveLength(1);
  });

  test("a locale.load with a literal tag becomes yuga.locale(pack), awaited or not", () => {
    const output = migrate(code`
import dayjs from "dayjs";
async function f() {
  const a = await dayjs.locale.load("fr");
  const b = dayjs.locale.load(\`de\`);
  dayjs.locale.load("it");
  return [a, b];
}
dayjs();
`);
    expect(output).toContain('import fr from "yugajs/locale/fr";');
    expect(output).toContain('import de from "yugajs/locale/de";');
    expect(output).toContain('import it from "yugajs/locale/it";');
    expect(output).toContain("const a = yuga.locale(fr);");
    expect(output).toContain("const b = yuga.locale(de);");
    expect(output).toContain("const yugaLocale = yuga.locale(it);");
    expect(output).not.toContain("locale.load");
    expect(todos(output)).toHaveLength(1);
  });

  test("a tag is canonical in the pack path, an invalid one stays with a TODO", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const a = dayjs.locale.load("en-gb");
const b = dayjs.locale.load("ZH-hant");
const c = dayjs.locale.load("en-GB");
const d = dayjs.locale.load("e-");
const e = dayjs.locale.load("abcdefghijkl");
dayjs();
`);
    expect(output).toContain('import enGB from "yugajs/locale/en-GB";');
    expect(output).toContain('import zhHant from "yugajs/locale/zh-Hant";');
    expect(output.match(/yugajs\/locale\/en-GB/g)).toHaveLength(1);
    expect(output).toContain("const c = yuga.locale(enGB);");
    expect(output).toContain('yuga.locale.load("abcdefghijkl")');
    expect(todos(output).length).toBeGreaterThan(0);
  });

  test("a hyphenated tag is a camel-cased id, and a tag loaded twice is one import", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const a = dayjs.locale.load("en-GB");
const b = dayjs.locale.load("zh-Hant");
const c = dayjs.locale.load("en-GB");
dayjs();
`);
    expect(output).toContain('import enGB from "yugajs/locale/en-GB";');
    expect(output).toContain('import zhHant from "yugajs/locale/zh-Hant";');
    expect(output.match(/yugajs\/locale\/en-GB/g)).toHaveLength(1);
    expect(output).toContain("const c = yuga.locale(enGB);");
  });

  test("several locale.load and setter pairs get distinct ids", () => {
    const output = migrate(code`
import dayjs from "dayjs";
async function f() {
  await dayjs.locale.load("fr");
  dayjs.locale("fr");
  await dayjs.locale.load("de");
  dayjs.locale("de");
}
dayjs();
`);
    expect(output).toContain("const yugaLocale = yuga.locale(fr);");
    expect(output).toContain("const yugaLocale2 = yuga.locale(de);");
    expect(output).not.toContain("locale.load");
  });

  test("a pack id that clashes with a binding of the file is numbered", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const fr = 1;
const a = dayjs.locale.load("fr");
dayjs();
`);
    expect(output).toContain('import fr2 from "yugajs/locale/fr";');
    expect(output).toContain("const a = yuga.locale(fr2);");
    expect(output).toContain("const fr = 1;");
  });

  test("a tag that that is a reserved word is prefixed", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const a = dayjs.locale.load("do");
const b = dayjs.locale.load("es-419");
dayjs();
`);
    expect(output).toContain('import localeDo from "yugajs/locale/do";');
    expect(output).toContain('import es419 from "yugajs/locale/es-419";');
  });

  test("a locale.load whose tag is not a literal stays, with a TODO", () => {
    const output = migrate(code`
import dayjs from "dayjs";
function f(tag) {
  dayjs.locale.load(tag);
  dayjs.locale.load(\`x-\${tag}\`);
  dayjs.locale.load("not a tag");
  dayjs.locale.load("he-u-ca-hebrew");
  dayjs.locale.load();
}
dayjs();
`);
    expect(output).toContain("yuga.locale.load(tag)");
    expect(output).toContain("yuga.locale.load(`x-${tag}`)");
    expect(output).toContain('yuga.locale.load("he-u-ca-hebrew")');
    expect(output).not.toContain("import fr");
    expect(todos(output).length).toBeGreaterThan(0);
    expect(output).toContain('import the pack from "yugajs/locale/<tag>"');
  });

  test("a locale.load with a spread stays, with a TODO", () => {
    const output = migrate(code`
import dayjs from "dayjs";
function f(tags) {
  dayjs.locale.load(...tags);
}
dayjs();
`);
    expect(output).toContain("yuga.locale.load(...tags)");
    expect(todos(output).length).toBeGreaterThan(0);
  });

  test("a locale statement in a plain function is a declaration without await", () => {
    const output = migrate(code`
import dayjs from "dayjs";
function f() {
  dayjs.locale("fr");
}
`);
    expect(output).toContain('const yugaLocale = yuga.locale("fr");');
    expect(output).not.toContain("await");
    expect(todos(output)).toHaveLength(1);
  });

  test("a locale setter inside an expression stays, with a TODO", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const x = (dayjs.locale("fr"), 1);
`);
    expect(output).toContain('yuga.locale("fr")');
    expect(output).not.toContain("await");
    expect(todos(output)).toHaveLength(1);
  });

  test("an instance locale with an object is defined once and used by its name", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const x = dayjs().locale("pirate", { months: [] });
`);
    expect(output).toContain("yuga.define(");
    expect(output).toContain(`const x = yuga().locale("pirate");`);
  });
});

describe("names that are not identifiers", () => {
  test("a re-export of the default under a string name stays, with a TODO", () => {
    const output = migrate(`export { default as "my dayjs" } from "dayjs";\n`);

    expect(output).toContain(`export { default as "my dayjs" } from "dayjs";`);
    expect(todos(output)).toHaveLength(1);
  });

  test("an export of the binding under a string name exports yuga under it", () => {
    expect(migrate(`import dayjs from "dayjs";\nexport { dayjs as "my dayjs" };\n`)).toBe(
      `import { yuga } from "yugajs";\nexport { yuga as "my dayjs" };\n`
    );
  });

  test("an export of a type under a string name is left for the reader", () => {
    const source = `import { Dayjs } from "dayjs";\nexport { Dayjs as "my type" };\n`;

    expect(() => migrate(source)).not.toThrow();
    expect(migrate(source)).toContain(`as "my type"`);
  });
});

describe("a spread before a locale object", () => {
  test("date.locale(...a, object) keeps the call, with a TODO", () => {
    const output = migrate(`import dayjs from "dayjs";\ndayjs().locale(...a, { name: "x" });\n`);

    expect(output).toContain(`yuga().locale(...a, { name: "x" });`);
    expect(todos(output)).toEqual([
      "date.locale(name, object) is gone: register the locale with yuga.define({ locales: { name: object } }), then use date.locale(name).",
    ]);
  });
});

describe("transform, the factory as a class", () => {
  test.each([
    ["x instanceof dayjs", "yuga.isYuga(x)"],
    ["!(x instanceof dayjs)", "!yuga.isYuga(x)"],
    ["x instanceof dayjs.Dayjs", "yuga.isYuga(x)"],
    ["x instanceof (dayjs as any).Dayjs", "yuga.isYuga(x)"],
    ["x instanceof dayjs().constructor", "yuga.isYuga(x)"],
  ])("rewrites %s", (before, after) => {
    const output = migrate(`import dayjs from "dayjs";\nexport const s = ${before};\n`);
    expect(output).toContain(`export const s = ${after};`);
    expect(output).not.toContain("TODO");
  });

  test("rewrites instanceof of the type imported as a value", () => {
    const output = migrate(
      `import { Dayjs } from "dayjs";\nexport const s = (x: object) => x instanceof Dayjs;\n`
    );
    expect(output).toBe(
      `import { yuga } from "yugajs";\nexport const s = (x: object) => yuga.isYuga(x);\n`
    );
  });

  test.each([
    "x.constructor === dayjs",
    "dayjs !== x.constructor",
    "x.constructor == dayjs.Dayjs",
    "dayjs.prototype",
    "dayjs.Ls",
  ])("flags %s", (expression) => {
    const { output, reports } = run(
      `import dayjs from "dayjs";\nexport const s = ${expression};\n`
    );
    expect(output).toContain("TODO(yuga):");
    expect(reports).toHaveLength(1);
  });

  test.each([
    [`export type { Dayjs } from "dayjs";`, `export type { Yuga as Dayjs } from "yugajs";`],
    [`export { Dayjs as Day } from "dayjs";`, `export type { Yuga as Day } from "yugajs";`],
    [
      `export { default, type Dayjs } from "dayjs";`,
      `export { yuga as default } from "yugajs";\nexport type { Yuga as Dayjs } from "yugajs";`,
    ],
  ])("rewrites %s", (before, after) => {
    expect(migrate(`${before}\n`)).toBe(`${after}\n`);
  });

  test("keeps the types it can't re-export by name", () => {
    const output = migrate(`export type { Dayjs, ConfigType } from "dayjs";\n`);
    expect(output).toContain(`export type { Yuga as Dayjs } from "yugajs";`);
    expect(output).toContain(`export type { ConfigType } from "dayjs";`);
    expect(output).toContain("dayjs is re-exported");
  });
});

describe("transform, a jscodeshift run without what the CLI reads first", () => {
  test("leaves a file that imports nothing of Day.js untouched", () => {
    expect(
      run(`import a from "./missing";\nimport b from "some-package";\n`).output
    ).toBeUndefined();
  });
});

const withDayjs = (body: string): string => `import dayjs from "dayjs";\n${body}\n`;

describe("transform, aliases of the factory", () => {
  test("follows aliases, and aliases of aliases", () => {
    const { output, reports } = run(
      withDayjs(
        `const d = dayjs;\nlet e = d;\nvar f = e as typeof d;\nexport const s = (x: unknown) => d.isDayjs(x) || x instanceof e || !(x instanceof f);\nexport const t = f().tz();\nexport type T = typeof d;`
      )
    );
    expect(output).toContain("d.isYuga(x) || e.isYuga(x) || !f.isYuga(x)");
    expect(reports).toEqual([expect.stringContaining("tz() without a zone")]);
  });

  test("follows an alias declared in a function, only there", () => {
    const output = migrate(
      withDayjs(
        `export const a = (x: unknown) => {\n  const d = dayjs;\n  return d.isDayjs(x);\n};\nexport const b = (d: Date) => d.toString();`
      )
    );
    expect(output).toContain("return d.isYuga(x);");
    expect(output).not.toContain("TODO");
  });

  test("follows what a destructuring takes", () => {
    const { output, reports } = run(
      withDayjs(
        `const { utc, isDayjs, unix: at } = dayjs;\nexport const s = [utc().toString(), isDayjs(1), at(1)];`
      )
    );
    expect(output).toContain("const { utc, isYuga: isDayjs, unix: at } = yuga;");
    expect(reports).toEqual([expect.stringContaining("call toUTCString()")]);
  });

  test.each([
    "let d = dayjs;\nd = other;",
    "let d;\nd = dayjs;",
    "f(dayjs);",
    "new Picker(dayjs);",
    "export const o = { dayjs };",
    "export default { lib: dayjs };",
    "export const list = [dayjs];",
    "export class A {\n  lib = dayjs;\n}",
    "window.dayjs = dayjs;",
    "export const get = () => dayjs;",
    "export function get() {\n  return dayjs;\n}",
    "export const f = (d = dayjs) => d;",
    "export const d = options.lib || dayjs;",
    "const { tz } = dayjs;",
    "const { ...rest } = dayjs;",
    "const [a] = dayjs;",
  ])("flags where it escapes: %s", (body) => {
    const { reports } = run(withDayjs(body));
    expect(reports).toEqual([expect.stringContaining("can't follow")]);
  });

  test.each([
    "module.exports = dayjs;",
    "module.exports = { dayjs };",
    "exports.lib = dayjs;",
    "export default dayjs;",
    "export { dayjs };",
    "export const lib = dayjs;",
    "export const f = (dayjs: number) => [dayjs];",
    "if (dayjs) {\n  dayjs();\n}",
  ])("doesn't flag: %s", (body) => {
    expect(run(withDayjs(body)).reports).toEqual([]);
  });
});

describe("transform, re-exported types of other names", () => {
  test("names the yuga types that replace them", () => {
    const { output } = run(
      `export type { ConfigType, OpUnitType, ManipulateType } from "dayjs";\n`
    );
    expect(output).toContain(
      "ConfigType is yuga.Parsable, OpUnitType is yuga.Unit, ManipulateType is yuga.Unit"
    );
  });
});

describe("transform, a second run", () => {
  // NOTE: `run` itself runs every source twice.
  test.each([
    `export type { Dayjs, OpUnitType } from "dayjs";\nexport * from "dayjs";\n`,
    `export type { OpUnitType } from "dayjs";\nexport * from "dayjs";\n`,
    `export type { Dayjs, OpUnitType };\nimport dayjs, { type Dayjs, type OpUnitType } from "dayjs";\nexport * from "dayjs";\n`,
    `import { type Dayjs, type OpUnitType } from "dayjs";\nexport type { Dayjs, OpUnitType };\nexport * from "dayjs";\n`,
  ])("adds no TODO to %s", (source) => {
    expect(run(source).output).toContain("TODO(yuga):");
  });
});

describe("units and formats that read differently", () => {
  test.each(["date", "dates", "D", "Date"])("%s as a unit of diff, add and subtract", (unit) => {
    const output = migrate(code`
import dayjs from "dayjs";
export const a = dayjs().diff(dayjs(), "${unit}");
export const b = dayjs().add(1, "${unit}");
export const c = dayjs().subtract(1, "${unit}");
`);
    expect(todos(output)).toEqual(
      ["diff", "add", "subtract"].map(
        (method) =>
          `"${unit}" is ${unit === "D" ? "a day in" : "not a unit of"} ${method}()${unit === "D" ? "" : " in yugajs"}, Day.js counts it as milliseconds.`
      )
    );
  });

  test("other units and a unit that isn't a literal get no TODO", () => {
    const output = migrate(code`
import dayjs from "dayjs";
export const f = (unit) => [dayjs().diff(dayjs(), unit), dayjs().add(1, "day"), dayjs().add(1, "d")];
`);
    expect(todos(output)).toEqual([]);
  });
});

describe("format tokens that need advancedFormat or a locale", () => {
  const quarter =
    "Q in a format is the quarter, Day.js without advancedFormat prints the letter Q.";
  const ordinal = "only English has ordinals: in other locales Do prints the day without one.";

  test("Q without advancedFormat, in brackets or with the plugin it gets no TODO", () => {
    const format = `export const a = dayjs().format("[Q]Q YYYY");\nexport const b = dayjs().format("[Q] YYYY");\n`;
    expect(todos(migrate(`import dayjs from "dayjs";\n${format}`))).toEqual([quarter]);
    const extended = `import dayjs from "dayjs";\nimport advancedFormat from "dayjs/plugin/advancedFormat";\ndayjs.extend(advancedFormat);\n${format}`;
    expect(todos(migrate(extended))).toEqual([]);
  });

  test.each([`import "dayjs/locale/es";`, `export const l = dayjs().locale("pt-br");`])(
    "Do with %s",
    (locale) => {
      const output = migrate(
        `import dayjs from "dayjs";\nimport advancedFormat from "dayjs/plugin/advancedFormat";\ndayjs.extend(advancedFormat);\n${locale}\nexport const a = dayjs().format("Do MMMM");\n`
      );
      expect(todos(output)).toContain(ordinal);
    }
  );

  test("Do with only English gets no TODO", () => {
    const output = migrate(code`
import dayjs from "dayjs";
import "dayjs/locale/en-gb";
export const a = dayjs().locale("en").format("Do MMMM");
`);
    expect(todos(output)).not.toContain(ordinal);
  });
});

describe("units and formats on a value held in a variable", () => {
  test("date as a unit and Q are flagged, another format is not", () => {
    const output = migrate(code`
import dayjs from "dayjs";
const a = dayjs();
export const b = a.diff(a, "date");
export const c = a.format("[Q]Q YYYY");
export const d = messages.format("FAQ %s");
`);
    expect(todos(output)).toEqual([
      `"date" is not a unit of diff() in yugajs, Day.js counts it as milliseconds.`,
      "Q in a format is the quarter, Day.js without advancedFormat prints the letter Q.",
    ]);
  });
});

describe("only dates get a date's TODOs", () => {
  test("other add, diff and format calls get none", () => {
    const output = migrate(code`
import dayjs from "dayjs";
export const a = [formData.add(name, "date"), schema.add("createdAt", "date"), repo.diff(row, "date")];
export const b = [moment().format("Do"), numeral(n).format("0o Do"), dayjs()];
`);
    expect(todos(output)).toEqual([]);
  });

  test("Do without advancedFormat is flagged in English", () => {
    const output = migrate(
      `import dayjs from "dayjs";\nexport const a = dayjs().format("Do MMMM");\n`
    );
    expect(todos(output)).toEqual([
      "Do is the ordinal day, Day.js without advancedFormat prints the day and the letter o.",
    ]);
  });
});

describe("a name that isn't the date it looks like", () => {
  const quarter =
    "Q in a format is the quarter, Day.js without advancedFormat prints the letter Q.";

  test.each([
    [
      "a block's const of the same name",
      `const d = dayjs();\nif (n) {\n  const d = numeral(n);\n  d.format("Q");\n  d.add(1, "date");\n}`,
    ],
    [
      "a block's const, in a function of the block",
      `const d = dayjs();\n{\n  const d = numeral(n);\n  export const f = () => d.format("Q");\n}`,
    ],
    ["a variable set to something else", `let v = dayjs();\nv = numeral(1);\nv.format("Q");`],
    ["a duration", `const d = dayjs.duration(5);\nd.format("Q");\nd.add(1, "date");`],
    ["a copy of a duration", `const d = dayjs.duration(5);\nconst e = d.add(x);\ne.format("Q");`],
  ])("%s gets no TODO", (_, source) => {
    expect(todos(migrate(`import dayjs from "dayjs";\n${source}\n`))).toEqual([]);
  });

  test.each([
    [
      "a variable set to another date",
      `let v = dayjs();\nv = v.add(1, "day");\nv = dayjs(x);\nv.format("Q");`,
    ],
    [
      "a block's date of the same name",
      `const v = numeral(1);\n{\n  const v = dayjs();\n  v.format("Q");\n}`,
    ],
  ])("%s is still flagged", (_, source) => {
    expect(todos(migrate(`import dayjs from "dayjs";\n${source}\n`))).toEqual([quarter]);
  });
});

describe("dates known by what the file says", () => {
  const todo = `"date" is not a unit of diff() in yugajs, Day.js counts it as milliseconds.`;
  const header = `import dayjs, { Dayjs, type Dayjs as Day } from "dayjs";\n`;

  test.each([
    ["a parameter", `export const f = (d: Dayjs) => d.diff(x, "date");`],
    ["an alias and a union", `export const f = (d: Day | null | undefined) => d?.diff(x, "date");`],
    [
      "an optional parameter",
      `export function f(d?: dayjs.Dayjs) {\n  return d!.diff(x, "date");\n}`,
    ],
    ["a variable", `declare const d: Dayjs;\nexport const n = d.diff(x, "date");`],
    [
      "a class property",
      `export class C {\n  d: Dayjs;\n  f() {\n    return this.d.diff(x, "date");\n  }\n}`,
    ],
    [
      "a parameter property",
      `export class C {\n  constructor(private d: Dayjs) {}\n  f() {\n    return this.d.diff(x, "date");\n  }\n}`,
    ],
    [
      "an interface property",
      `interface R {\n  d: Dayjs;\n}\nexport const f = (r: R) => r.d.diff(x, "date");`,
    ],
    ["a cast", `export const n = (x as Dayjs).diff(y, "date");`],
    [
      "a return type",
      `function g(): Dayjs {\n  return x;\n}\nexport const n = g().diff(y, "date");`,
    ],
    [
      "every return",
      `const from = (c) => dayjs(c);\nconst b = from(1).utc();\nexport const n = b.diff(y, "date");`,
    ],
    [
      "every return of a block",
      `function g(c) {\n  if (c) {\n    return dayjs(c);\n  }\n  return dayjs();\n}\nexport const n = g().diff(y, "date");`,
    ],
    [
      "a function that returns another's date",
      `const inner = () => dayjs();\nconst outer = () => inner();\nexport const n = outer().diff(y, "date");`,
    ],
  ])("%s", (_form, body) => {
    expect(todos(migrate(header + body + "\n"))).toContain(todo);
  });

  test("what the file doesn't show gets none", () => {
    const output = migrate(`import dayjs, { Dayjs } from "dayjs";
import { make } from "./make";
function mixed(c) {
  if (c) {
    return dayjs(c);
  }
  return c;
}
export const f = (d: Date, day, form: FormData, schema: Schema, e: Dayjs | string) => [
  formData.add(name, "date"),
  form.add(name, "date"),
  schema.add("createdAt", "date"),
  repo.diff(row, "date"),
  d.diff(x, "date"),
  day.diff(x, "date"),
  e.diff(x, "date"),
  make().diff(x, "date"),
  mixed(1).diff(x, "date"),
];
`);
    expect(todos(output)).not.toContain(todo);
  });
});

const convert = (line: string): string =>
  migrate(
    `import dayjs from "dayjs";\nexport const run = (n: number) => {\n  const d = dayjs();\n  ${line}\n};\n`
  )
    .split("\n")
    .slice(3, -2)
    .join("\n")
    .trim();

describe("fields are properties", () => {
  test.each([
    ["d.year();", "d.year;"],
    ["d.month();", "d.month - 1;"],
    ["d.month() + 1;", "d.month;"],
    ["n - d.month();", "n - (d.month - 1);"],
    ["d.month().toString();", "(d.month - 1).toString();"],
    ["d.date();", "d.day;"],
    ["d.day();", "d.dayOfWeek % 7;"],
    ["d.hour();", "d.hour;"],
    ["d.minute();", "d.minute;"],
    ["d.second();", "d.second;"],
    ["d.millisecond();", "d.millisecond;"],
    ["d.quarter();", "d.quarter;"],
    ["d.daysInMonth();", "d.daysInMonth;"],
    ["d.dayOfYear();", "d.dayOfYear;"],
    ["d.week();", "d.localeWeek;"],
    ["d.weekYear();", "d.localeWeekYear;"],
    ["d.isoWeek();", "d.weekOfYear;"],
    ["d.isoWeekYear();", "d.yearOfWeek;"],
    ["d.isoWeekday();", "d.dayOfWeek;"],
    ["d.weekday();", "d.localeDayOfWeek - 1;"],
    ["d.isoWeeksInYear();", 'd.set("month", 7).weeksInYear;'],
    ["d.locale();", "d.localeName;"],
    ["d.utcOffset();", 'd.utcOffset(0, true).diff(d, "minute");'],
    ["d?.year();", "d?.year;"],
    ['d.get("month");', "d.month - 1;"],
    ['d.get("dates");', "d.day;"],
    ['d.get("d");', "d.dayOfWeek % 7;"],
    ['d.startOf("date");', 'd.startOf("day");'],
    ["d.year(n);", 'd.set("year", n);'],
    ["d.month(0);", 'd.set("month", 1);'],
    ["d.month(d.month());", 'd.set("month", d.month);'],
    ["d.month(n);", 'd.set("month", 1).add(n, "month");'],
    ["d.date(28);", 'd.set("day", 28);'],
    ["d.date(31);", 'd.set("day", 1).add(30, "day");'],
    ["d.date(n);", 'd.set("day", 1).add(n - 1, "day");'],
    ["d.day(1);", 'd.add(1 - d.dayOfWeek % 7, "day");'],
    ["d.hour(23);", 'd.set("hour", 23);'],
    ["d.hour(d.hour());", 'd.set("hour", d.hour);'],
    ["d.quarter(n);", 'd.add((n - d.quarter) * 3, "month");'],
    ["d.week(3);", 'd.add((3 - d.localeWeek) * 7, "day");'],
    ["d.isoWeek(n);", 'd.add((n - d.weekOfYear) * 7, "day");'],
    ["d.dayOfYear(60);", 'd.set("dayOfYear", 60);'],
    ["d.isoWeekday(7);", 'd.set("dayOfWeek", 7);'],
    ["d.weekday(0);", 'd.set("localeDayOfWeek", 1);'],
    ['d.set("date", 3);', 'd.set("day", 3);'],
    ['d.set("month", 11);', 'd.set("month", 12);'],
    ["dayjs().month(1).year();", 'yuga().set("month", 2).year;'],
    ["dayjs.duration(5).hours();", "yuga.duration(5).hours;"],
    ["dayjs({ year: 2024, month: 0, date: 1 });", "yuga({ year: 2024, month: 1, day: 1 });"],
  ])("%s", (line, expected) => {
    expect(convert(line)).toBe(expected);
  });

  test.each([
    ["d.hour(24);", "out of its range"],
    ["d.minute(n);", "out of its range"],
    ["dayjs().day(1);", "rolls over in Day.js"],
    ["d?.month();", "may be missing"],
    ["[d].map(d.year);", "isn't a function any more"],
    ["d.set(n, 1);", "check the unit of set()"],
    ["d.toObject();", "toObject() gives year"],
    ["d.toArray();", "month is 1 to 12"],
    ["dayjs().utcOffset();", "offset is text"],
    ["((x) => x.month())(n);", "if this is a date"],
    ['((x) => x.set("day", 1))(n);', "if this is a date"],
    ['d.month("May");', "not a number"],
    ["dayjs([...n]);", "months from 0"],
  ])("%s gets a TODO", (line, message) => {
    expect(convert(line)).toContain(message);
  });

  test("a schema of another package is not a date", () => {
    const source = `import dayjs from "dayjs";\nimport { z } from "zod";\nexport const s = z.date();\n`;
    expect(migrate(source)).toContain("z.date();");
    expect(migrate(source)).not.toContain("TODO");
  });

  test("a date typed with Day.js's type, with no other use of it", () => {
    expect(
      migrate(`import type { Dayjs } from "dayjs";\nexport const f = (d: Dayjs) => d.date();\n`)
    ).toContain("d.day;");
  });
});

const withPlugin = (body: string): string =>
  migrate(
    `import dayjs from "dayjs";\nimport objectSupport from "dayjs/plugin/objectSupport";\nimport { parts } from "./parts";\ndayjs.extend(objectSupport);\n${body}\n`
  );

describe("fields are properties: no silent difference", () => {
  test.each([
    ["d.month()!.toString();", "(d.month - 1).toString();"],
    ["d.month()! + 1;", "d.month;"],
    ["d.day()! * 2;", "d.dayOfWeek % 7 * 2;"],
    ["d.year()!;", "d.year;"],
    ["d.month() + /* c */ 1;", "d.month/* c */;"],
    ["d.date(d.date());", 'd.set("day", 1).add(d.day - 1, "day");'],
    ["d.dayOfYear(d.dayOfYear());", 'd.add(d.dayOfYear - d.dayOfYear, "day");'],
    ["dayjs({ year: 2024, month: 11, day: 1, date: 31 });", "day: 31"],
    ['dayjs({ month: "3" });', "yuga({ month: 4 });"],
    ["d.isSame({ month: 0 });", "d.isSame({ month: 1 });"],
    ["d.diff([2024, 0, 1]);", "d.diff([2024, 1, 1]);"],
    ["d.isBetween([2024, 0], { month: 1 });", "d.isBetween([2024, 1], { month: 2 });"],
    ['dayjs.tz([2024, 1, 1], "Europe/Paris");', 'yuga([2024, 2, 1]).tz("Europe/Paris");'],
    ["const parts = { month: 0 };\n  dayjs(parts);", "month: 1"],
    ["dayjs(n ? { month: 1 } : [2024, 1]);", "yuga(n ? { month: 2 } : [2024, 2]);"],
  ])("%s", (line, expected) => {
    expect(convert(line)).toContain(expected);
  });

  test.each([
    "[d.year(), d.month(), d.date()]",
    "{ year: d.year(), month: d.month(), date: d.date() }",
  ])("the parts of one date are in range: %s", (parts) => {
    expect(convert(`dayjs(${parts});`)).not.toContain("TODO");
  });

  test.each([
    ["d.set({ date: d.date() + 7 });", "past its range"],
    ["d.set({ month: 12 });", "past its range"],
    ["dayjs({ month: n });", "past its range"],
    ["dayjs([2024, 1, 31]);", "past its range"],
    ["d.add({ date: 1 });", "Day.js adds milliseconds"],
    ["dayjs([2024, 12, 1]);", "past its range"],
    ["dayjs([d.year(), d.month() + 1, 1]);", "past its range"],
    ["dayjs([d.year(), d.month(), 0]);", "below 1 is invalid"],
    ["dayjs({ year: 2024, month: -1 });", "below 1 is invalid"],
    ["dayjs([d.year() + 1, d.month(), d.date()]);", "past its range"],
    ["const parts = { month: 0 };\n  console.log(parts);\n  dayjs(parts);", "months from 0"],
    ["dayjs(...[n]);", "months from 0"],
    ['d.get("date");\n  ((x) => x.get("date"))(n);', "if this is a date"],
  ])("%s gets a TODO", (line, message) => {
    expect(convert(line)).toContain(message);
  });

  test.each([
    "export const f = (p: number[]) => dayjs(p);",
    "export const f = (p) => dayjs(p);",
    "export const a = dayjs(parts);",
  ])("%s gets a TODO with objectSupport", (body) => {
    expect(withPlugin(body)).toContain("months from 0");
  });

  test.each([
    "export const f = (p: string) => dayjs(p);",
    "export const f = (p: Date | number) => dayjs(p);",
    'export const f = () => { const p = "2024-01-01"; return dayjs(p); };',
    "export const f = () => { const a = dayjs(); return dayjs(a); };",
  ])("%s gets none", (body) => {
    expect(withPlugin(body)).not.toContain("TODO");
  });

  test("chains of yugajs's own yuga are left alone", () => {
    const source = `import dayjs from "dayjs";\nimport { yuga } from "yugajs";\nexport const a = yuga({ month: 1 });\na.set("month", 1);\na.set("day", 3);\nexport const b = yuga().set("month", 2).startOf("day");\nexport const c = dayjs().month();\n`;
    const output = migrate(source);
    for (const line of [
      "yuga({ month: 1 });",
      'a.set("month", 1);',
      'a.set("day", 3);',
      'yuga().set("month", 2)',
    ]) {
      expect(output).toContain(line);
    }
    expect(output).not.toContain("TODO");
  });

  test.each([
    "class A { span = dayjs.duration(5); f() { return this.span.hours(); } }",
    "class A { constructor() { this.span = dayjs.duration(5); } f() { return this.span.hours(); } }",
    "const f = (a: { span: Duration }) => a.span.hours();",
    "const o = { span: dayjs.duration(5) };\nconst { span } = o;\nspan.hours();",
  ])("a duration held in %s", (body) => {
    const output = migrate(
      `import dayjs from "dayjs";\nimport type { Duration } from "dayjs/plugin/duration";\n${body}\n`
    );
    expect(output).toContain("span.hours");
    expect(output).not.toContain("span.hours()");
  });

  test("a duration's weeks() has no TODO about the week of a date", () => {
    expect(convert("dayjs.duration(5).weeks();")).toBe("yuga.duration(5).weeks;");
  });

  test("a local alias is not a package", () => {
    expect(
      migrate(
        `import dayjs from "dayjs";\nimport { d } from "src/x";\nexport const m = d.month();\n`
      )
    ).toContain("if this is a date");
  });
});

const mixed = (body: string): string =>
  `import dayjs from "dayjs";\nimport { yuga } from "yugajs";\n${body}\n`;

describe("fields are properties: shared constants and later runs", () => {
  test.each([
    ["a const yugajs's yuga reads too", "const p = { month: 1 };\nyuga(p);\ndayjs(p);"],
    ["an exported const", "export const p = { month: 1 };\ndayjs(p);"],
    ["a const exported by name", "const p = { month: 1 };\ndayjs(p);\nexport { p };"],
  ])("%s keeps its months, with a TODO", (_name, body) => {
    const output = migrate(mixed(body));
    expect(output).toContain("month: 1");
    expect(output).toContain("months from 0");
  });

  test("a property of the same name is not a use of the const", () => {
    const output = migrate(
      mixed("const h = { month: 1 };\nconsole.log(r.h, { h: 2 });\ndayjs(h);")
    );
    expect(output).toContain("month: 2");
    expect(output).not.toContain("TODO");
  });

  test("a field of yugajs's own yuga is not a method of Day.js", () => {
    expect(
      migrate(mixed("export const m = yuga().month;\nexport const n = dayjs().year();"))
    ).not.toContain("TODO");
  });

  test("the TODO of an unseen object of tz names the zone", () => {
    const output = migrate(
      `import dayjs from "dayjs";\nimport objectSupport from "dayjs/plugin/objectSupport";\ndayjs.extend(objectSupport);\nexport const f = (p, zone) => dayjs.tz(p, zone);\n`
    );
    expect(output).toContain("write yuga(x).tz(zone)");
  });
});

describe("dates as text and JSON", () => {
  const header = `import dayjs, { Dayjs } from "dayjs";\n`;
  const body = (source: string, path?: string): string =>
    migrate(header + source + "\n", path)
      .split("\n")
      .slice(1, -1)
      .join("\n");
  const orNull = "d.or(null)?.toISOString() ?? null";
  const read = `const d = dayjs("2024-05-15");\n`;

  test.each([
    ["toJSON()", "d.toJSON();", `${orNull};`],
    ["toJSON() inside an expression", "f(x || d.toJSON());", `f(x || (${orNull}));`],
    ["toJSON() before a member", "d.toJSON().slice(0, 4);", `(${orNull}).slice(0, 4);`],
    ["toString()", "d.toString();", "d.toUTCString();"],
    [
      "toString() of a changed date",
      'd.add(1, "day").toString();',
      'd.add(1, "day").toUTCString();',
    ],
    ["toLocaleString()", 'd.toLocaleString("fr", { month: "long" });', "d.toUTCString();"],
    ["String()", "String(d);", "d.toUTCString();"],
    ["a template", "`at ${d} ${d.year()}`;", "`at ${d.toUTCString()} ${d.year}`;"],
    ["+ a text, which is valueOf() in both", 'd + "";', 'd + "";'],
    ["JSON.stringify of a date", "JSON.stringify(d);", `JSON.stringify(${orNull});`],
    [
      "JSON.stringify of a literal",
      "JSON.stringify({ d, list: [d, 1], deep: { at: d } });",
      `JSON.stringify({ d: ${orNull}, list: [${orNull}, 1], deep: { at: ${orNull} } });`,
    ],
    [
      "the calls inside what JSON.stringify is given",
      "JSON.stringify([d.toString(), `${d}`, d.toJSON()]);",
      `JSON.stringify([d.toUTCString(), \`\${d.toUTCString()}\`, ${orNull}]);`,
    ],
    [
      "a call inside a template",
      "`${d.toString()} ${d}`;",
      "`${d.toUTCString()} ${d.toUTCString()}`;",
    ],
  ])("%s", (_form, source, expected) => {
    expect(body(read + source)).toBe(`const d = yuga("2024-05-15");\n${expected}`);
  });

  test("a date that is surely valid is written without a check", () => {
    expect(body("dayjs().toJSON();")).toBe("yuga().toISOString();");
    expect(body('dayjs.utc().startOf("day").toJSON();')).toBe(
      'yuga.utc().startOf("day").toISOString();'
    );
    const typed = "export const f = (d: Dayjs) => d.toJSON();";
    expect(body(typed)).toBe("export const f = (d: Yuga) => d.toISOString();");
    expect(body(typed, "file.js")).toContain("d.or(null)?.toISOString() ?? null");
    expect(body("dayjs().add(n, 'day').toJSON();")).toContain("?? null");
  });

  test.each([
    ["an optional call", `${read}d?.toJSON();`],
    ["String() of one that may be missing", "export const f = (d?: Dayjs) => String(d);"],
    ["a template of one that may be null", "export const f = (d: Dayjs | null) => `${d}`;"],
    [
      "JSON.stringify of one that may be missing",
      "export const f = (d?: Dayjs) => JSON.stringify({ d });",
    ],
    ["JSON.stringify with a replacer", `${read}JSON.stringify(d, (key, value) => value);`],
    ["toLocaleString() with arguments that run code", `${read}d.toLocaleString(locale());`],
    ["toString() of what may be a date", "dayjs().foo().toString();"],
  ])("%s gets a TODO", (_form, source) => {
    expect(run(header + source + "\n").reports).toHaveLength(1);
  });

  test("what the file doesn't show is a date is left alone", () => {
    const source = `export const f = (x, y: Date) => [x.toJSON(), x.toString(), String(y), \`\${x}\`, JSON.stringify({ x, y })];
export const g = () => [dayjs.duration(1).toJSON(), dayjs.duration(1).toString(), dayjs.duration(1).toLocaleString(), dayjs().format().toString()];
export const h = (d: Dayjs) => tag\`\${d}\`;`;
    const { output, reports } = run(header + source + "\n");
    expect(reports).toEqual([]);
    expect(output).not.toMatch(/toUTCString|toISOString/);
  });

  test("the text of yugajs's own dates is kept", () => {
    const source = `import { yuga, type Yuga } from "yugajs";\nexport const f = (d: Yuga) => [d.toJSON(), \`\${yuga()}\`];\n`;
    expect(migrate(source)).toBe(source);
  });
});

describe("a variable is a date only when all it is given is one", () => {
  const header = `import dayjs, { Dayjs } from "dayjs";\n`;
  const out = (source: string) => run(header + source + "\n");

  test.each([
    ["a text", 'd = d.format("YYYY");'],
    ["what may be anything", "d = find();"],
    ["a number", "d = d.valueOf();"],
    ["+=", "d += 1;"],
    ["a destructuring", "[d] = list;"],
    ["an object's destructuring", "({ d } = found);"],
    ["a loop", "for (d of list) {}"],
    ["a closure", 'const set = () => {\n  d = "";\n};'],
    ["??=", "d ??= find();"],
    ["||=", "d ||= find();"],
    ["a method it doesn't know", "d = d.other();"],
  ])("set to %s: a TODO", (_, assignment) => {
    const { output } = out(
      `let d = dayjs();\n${assignment}\nf(String(d), \`\${d}\`, d.toString(), d.toJSON(), d.toLocaleString(), JSON.stringify({ d }));`
    );
    expect(output!.replaceAll(/\/\/ TODO.*\n/g, "")).not.toMatch(/toUTCString|toISOString/);
    expect(todos(output!)).toContainEqual(expect.stringContaining("toUTCString()"));
    expect(todos(output!)).toContainEqual(expect.stringContaining("toISOString()"));
  });

  test("set to other dates: rewritten", () => {
    const { output, reports } = out(
      'let d = dayjs();\nd = d.add(1, "day");\nd ??= dayjs();\nd ||= dayjs.utc();\nf(`${d}`, d.month());'
    );
    expect(output).toContain("f(`${d.toUTCString()}`, d.month - 1);");
    expect(reports).toEqual([]);
  });

  test("a let without a value may be missing as text, its fields are a date's", () => {
    const { output, reports } = out("let d;\nd = dayjs();\nf(`${d}`, d.month());");
    expect(output).toContain("f(`${d}`, d.month - 1);");
    expect(reports).toEqual([expect.stringContaining("call toUTCString()")]);
  });

  test("a parameter with a date by default may be anything", () => {
    const { output, reports } = out("export const g = (d = dayjs()) => String(d);");
    expect(output).toContain("String(d)");
    expect(reports).toHaveLength(1);
  });

  test("a typed name set to a text is no date", () => {
    const { output, reports } = out(
      'export function g(d: Dayjs) {\n  d = d.format("Y");\n  return `${d}`;\n}'
    );
    expect(output).toContain("return `${d}`;");
    expect(reports).toHaveLength(1);
  });

  test("a field's method of a mix is left with a TODO", () => {
    const { output, reports } = out(
      "let d = dayjs();\nd = find();\nf(d.month());\nf(d.set({ month: 1 }));\nf(d.utcOffset());"
    );
    expect(output).toContain("f(d.month());\n");
    expect(output).toContain("f(d.set({ month: 1 }));");
    expect(output).toContain("f(d.utcOffset());");
    expect(reports).toHaveLength(3);
  });

  test("a name declared again is another one", () => {
    const { output, reports } = out(
      "const d = dayjs();\n{\n  const { d } = found;\n  f(String(d));\n}\nfor (const d of xs) f(String(d));\ntry {} catch (d) {\n  f(String(d));\n}\nys.map((d) => String(d));\nexport const j = ({ d }) => String(d);"
    );
    expect(output).not.toContain("toUTCString");
    expect(reports).toEqual([]);
  });
});

describe("dates from an expression", () => {
  const header = `import dayjs, { Dayjs } from "dayjs";\n`;
  const out = (source: string) => run(header + source + "\n");

  test.each([
    ["a ternary", "x ? dayjs(x) : dayjs()"],
    ["||", "dayjs(x) || dayjs()"],
    ["??", "dayjs(x) ?? dayjs()"],
    ["&&", "dayjs(x) && dayjs()"],
    ["a comma", "(f(), dayjs())"],
    ["await", "await dayjs()"],
    ["await of a function", "await load()"],
    ["as", "x as Dayjs"],
    ["satisfies", "dayjs() satisfies Dayjs"],
    ["parentheses and !", "(dayjs())!"],
  ])("%s of dates is a date", (_, expression) => {
    const { output, reports } = out(
      `export async function g() {\n  const d = ${expression};\n  return [d.toString(), \`\${d}\`, String(${expression}), d.month()];\n}\nasync function load() {\n  return dayjs();\n}`
    );
    expect(reports).toEqual([]);
    expect(output!.match(/toUTCString\(\)/g)).toHaveLength(3);
    expect(output).toContain("d.month - 1");
  });

  test.each([
    ["a ternary", "c ? dayjs() : 5"],
    ["||", "x || dayjs()"],
    ["??", "x ?? dayjs()"],
    ["&&", "x && dayjs()"],
    ["a ternary with null", "c ? dayjs() : null"],
  ])("%s with another value gets a TODO", (_, expression) => {
    const { output, reports } = out(`const d = ${expression};\nf(\`\${d}\`);`);
    expect(output).toContain("f(`${d}`);");
    expect(reports).toHaveLength(1);
  });

  test("a cast keeps its parentheses", () => {
    expect(out("f(String(x as Dayjs));").output).toContain("f((x as Yuga).toUTCString());");
    expect(out("f(String(dayjs() as Dayjs));").output).toContain(
      "f((yuga() as Yuga).toUTCString());"
    );
  });
});

describe("the dates of a typed list, and of functions of the file", () => {
  const header = `import dayjs, { Dayjs } from "dayjs";\n`;
  const out = (source: string) => run(header + source + "\n");

  test.each([
    ["for…of", "for (const d of many) f(String(d));", "for (const d of many) f(d.toUTCString());"],
    ["map", "many.map((d) => `${d}`);", "many.map((d) => `${d.toUTCString()}`);"],
    ["forEach", "many.forEach((d) => f(d.month()));", "many.forEach((d) => f(d.month - 1));"],
    [
      "filter",
      "many.filter((d) => d.month() > 1).map((e) => String(e));",
      "many.filter((d) => d.month - 1 > 1).map((e) => e.toUTCString());",
    ],
    [
      "sort",
      "many.sort((a, b) => a.month() - b.month());",
      "many.sort((a, b) => a.month - 1 - (b.month - 1));",
    ],
    ["an index", "f(many[0].toString());", "f(many[0].toUTCString());"],
    ["a literal list", "[dayjs()].map((d) => String(d));", "[yuga()].map((d) => d.toUTCString());"],
  ])("%s", (_, body, expected) => {
    const { output, reports } = out(`export const g = (many: Dayjs[]) => {\n  ${body}\n};`);
    expect(output).toContain(expected);
    expect(reports).toEqual([]);
  });

  test.each([
    ["an element past the end", "f(`${many[i]}`);"],
    ["a destructured element", "const [d] = many;\n  f(String(d));"],
    ["JSON.stringify of the list", "f(JSON.stringify(many));"],
    ["at()", "f(many.at(0)?.toJSON());"],
  ])("%s gets a TODO", (_, body) => {
    expect(out(`export const g = (many: Dayjs[]) => {\n  ${body}\n};`).reports).toHaveLength(1);
  });

  test("Array<Dayjs>, readonly and nullable elements, a list property", () => {
    const { output, reports } = out(
      "export const g = (many: readonly (Dayjs | null)[], o: { all: Array<Dayjs> }) => {\n  many.map((d) => `${d}`);\n  return o.all.map((d) => String(d));\n};"
    );
    expect(output).toContain("many.map((d) => `${d}`);");
    expect(output).toContain("o.all.map((d) => d.toUTCString())");
    expect(reports).toHaveLength(1);
  });

  test("a function typed to return a date, or one whose returns are dates", () => {
    const { output, reports } = out(
      "function make(): Dayjs {\n  return x;\n}\nfunction start() {\n  return dayjs();\n}\nf(String(make()), String(start()));"
    );
    expect(output).toContain("f(make().toUTCString(), start().toUTCString());");
    expect(reports).toEqual([]);
  });

  test("one that may return null gets a TODO", () => {
    const { output, reports } = out(
      "function maybe(): Dayjs | null {\n  return null;\n}\nf(String(maybe()));"
    );
    expect(output).toContain("f(String(maybe()));");
    expect(reports).toHaveLength(1);
  });

  test("a date or a text gets a TODO", () => {
    expect(out("export const g = (e: Dayjs | string) => `${e}`;").reports).toHaveLength(1);
  });
});

describe("dates destructured out of a typed value", () => {
  const header = `import dayjs, { Dayjs } from "dayjs";
interface Props {
  created: Dayjs;
  at?: Dayjs;
  deep: { end: Dayjs | null; items: { at: Dayjs }[] };
}
`;
  const out = (source: string) => run(header + source + "\n");

  test.each([
    ["a parameter", "({ created }: Props) => `${created}`"],
    ["a type literal", "({ created }: { created: Dayjs }) => `${created}`"],
    ["renamed, with a default", "({ created: c = dayjs() }: { created?: Dayjs }) => `${c}`"],
    ["an optional one with a default", "({ at = dayjs() }: Props) => `${at}`"],
    ["a variable", "(p: Props) => {\n  const { created } = p;\n  return `${created}`;\n}"],
    ["nested", "({ deep: { items } }: Props) => items.map((i) => `${i.at}`)"],
    ["of an element", "({ deep }: Props) => deep.items.map(({ at }) => `${at}`)"],
    ["a loop", "(p: Props) => {\n  for (const { at } of p.deep.items) f(`${at}`);\n}"],
    ["a property", "(p: Props) => `${p.created}`"],
  ])("%s", (_, body) => {
    const { output, reports } = out(`export const g = ${body};`);
    expect(output).toContain(".toUTCString()}`");
    expect(reports).toEqual([]);
  });

  test("a component typed with its props", () => {
    const { output } = out("export const C: React.FC<Props> = ({ created }) => String(created);");
    expect(output).toContain("=> created.toUTCString();");
  });

  test.each([
    ["one that may be null", "({ deep: { end } }: Props) => `${end}`"],
    ["one that may be missing", "({ at }: Props) => `${at}`"],
    [
      "one set to anything",
      "({ created }: Props) => {\n  created = find();\n  return `${created}`;\n}",
    ],
  ])("%s gets a TODO", (_, body) => {
    const { output, reports } = out(`export const g = ${body};`);
    expect(output).not.toContain("toUTCString()}`");
    expect(reports).toHaveLength(1);
  });
});

describe("a copy of a list of dates", () => {
  const header = `import dayjs, { Dayjs } from "dayjs";\n`;

  test.each([
    ["a spread", "[...l]"],
    ["slice()", "l.slice()"],
    ["Array.from()", "Array.from(l)"],
  ])("%s is a list of dates", (_, copy) => {
    const { output, reports } = run(
      `${header}export const g = (l: Dayjs[]) => ${copy}.map((d) => String(d));\n`
    );
    expect(output).toContain(".map((d) => d.toUTCString());");
    expect(reports).toEqual([]);
  });

  test.each(["l", "{ l }", "[...l]", "l.slice()", "Array.from(l)", "{ ...o, l }"])(
    "JSON.stringify(%s) gets a TODO",
    (value) => {
      const source = `${header}export const g = (l: Dayjs[]) => JSON.stringify(${value});\n`;
      expect(run(source).reports).toEqual([expect.stringContaining("toISOString()")]);
    }
  );
});

describe("dates held by React's hooks", () => {
  const header = `import dayjs, { Dayjs } from "dayjs";\nimport { useMemo, useRef, useState } from "react";\n`;
  const out = (body: string) => run(`${header}export function useIt() {\n${body}\n}\n`, "file.tsx");

  test.each([
    ["a typed state", "const [at] = useState<Dayjs>(dayjs());"],
    ["an untyped state", "const [at] = useState(dayjs());"],
    ["a lazy state", "const [at] = useState(() => dayjs());"],
    ["a memo", "const at = useMemo(() => dayjs(), []);"],
    [
      "a state set to dates",
      'const [at, setAt] = useState(dayjs());\n  setAt((p) => p.add(1, "day"));\n  setAt(dayjs());\n  useEffect(() => {}, [setAt]);',
    ],
    [
      "a typed state whose setter is passed on",
      "const [at, setAt] = useState<Dayjs>(dayjs());\n  on(setAt);",
    ],
  ])("%s is a date", (_, body) => {
    const { output, reports } = out(`  ${body}\n  return [String(at), at.month()];`);
    expect(output).toContain("return [at.toUTCString(), at.month - 1];");
    expect(reports).toEqual([]);
  });

  test("a ref's current is a date", () => {
    const { output, reports } = out(
      "  const typed = useRef<Dayjs>(dayjs());\n  const bare = useRef(dayjs());\n  return [String(typed.current), String(bare.current)];"
    );
    expect(output).toContain("return [typed.current.toUTCString(), bare.current.toUTCString()];");
    expect(reports).toEqual([]);
  });

  test.each([
    ["a state that may be null", "const [at] = useState<Dayjs | null>(null);", "at"],
    ["a state without a value", "const [at] = useState<Dayjs>();", "at"],
    ["a state set to a text", 'const [at, setAt] = useState(dayjs());\n  setAt("");', "at"],
    [
      "an untyped state whose setter is passed on",
      "const [at, setAt] = useState(dayjs());\n  on(setAt);",
      "at",
    ],
    ["a ref without a value yet", "const at = useRef<Dayjs>(null);", "at.current"],
    ["a ref set to anything", "const at = useRef(dayjs());\n  at.current = find();", "at.current"],
  ])("%s gets a TODO", (_, body, value) => {
    const { output, reports } = out(`  ${body}\n  return String(${value});`);
    expect(output).toContain(`return String(${value});`);
    expect(reports).toHaveLength(1);
  });

  test("a state of a list is a list", () => {
    const { output } = out(
      "  const [all] = useState<Dayjs[]>([]);\n  return all.map((d) => String(d));"
    );
    expect(output).toContain("all.map((d) => d.toUTCString())");
  });

  test("the dates of a list of objects", () => {
    const { output, reports } = run(
      `${header}export const f = (items: { at: Dayjs }[]) => {\n  for (const i of items) g(String(i.at));\n  return items.map(({ at }) => String(at));\n};\n`
    );
    expect(output).toContain("g(i.at.toUTCString())");
    expect(output).toContain("return items.map(({ at }) => at.toUTCString());");
    expect(reports).toEqual([]);
  });
});

describe("a var is seen beyond its block", () => {
  const header = `import dayjs from "dayjs";\n`;

  test.each([
    ["set only in a condition", "if (x) {\n  var d = dayjs();\n}\nf(`${d}`);"],
    ["read above its value", "f(`${d}`);\nvar d = dayjs();"],
    ["read after a loop", "for (const x of xs) {\n  var d = dayjs();\n}\nf(`${d}`);"],
  ])("%s gets a TODO", (_, body) => {
    const { output, reports } = run(`${header}${body}\n`);
    expect(output).toContain("f(`${d}`);");
    expect(reports).toHaveLength(1);
  });

  test.each([
    ["in its block", "if (x) {\n  var d = dayjs();\n  f(`${d}`);\n}"],
    ["below it", "var d = dayjs();\nif (x) f(`${d}`);"],
  ])("read %s it is a date", (_, body) => {
    const { output, reports } = run(`${header}${body}\n`);
    expect(output).toContain("f(`${d.toUTCString()}`);");
    expect(reports).toEqual([]);
  });
});

describe("calls that may give no date", () => {
  const header = `import dayjs from "dayjs";\nimport minMax from "dayjs/plugin/minMax";\ndayjs.extend(minMax);\n`;

  test.each([
    ["the max of a list", "(l) => `${dayjs.max(l)}`"],
    ["the min of a list", "(l) => String(dayjs.min(l))"],
    ["a max of no date for sure", "(a) => `${dayjs.max(a, a)}`"],
    ["a max in JSON", "(l) => JSON.stringify({ last: dayjs.max(l) })"],
  ])("%s gets a TODO", (_, body) => {
    const { output, reports } = run(`${header}export const f = ${body};\n`);
    expect(output).not.toContain("toUTCString()}");
    expect(output).not.toContain(".toISOString");
    expect(reports.length).toBeGreaterThan(0);
  });

  test.each([
    ["a max of a date and another", "(a) => `${dayjs.max(dayjs(), a)}`"],
    ["a min of a list written in place", "(a) => `${dayjs.min([dayjs(a), dayjs()])}`"],
  ])("%s is a date", (_, body) => {
    const { output, reports } = run(`${header}export const f = ${body};\n`);
    expect(output).toContain(".toUTCString()}`");
    expect(reports).toEqual([]);
  });
});

describe("a list without a type is of dates only when all that is put in it is one", () => {
  const header = `import dayjs from "dayjs";\nconst l = [dayjs()];\n`;
  const read = "f(l.map((d) => `${d}`));";

  test.each([
    ["push of what may be null", "l.push(x ? dayjs(x) : null);"],
    ["push of a text", 'l.push("x");'],
    ["unshift", "l.unshift(x);"],
    ["splice", 'l.splice(0, 1, "x");'],
    ["an index", 'l[1] = "x";'],
    ["a function it is passed to", "change(l);"],
    ["a property of an argument", "change({ l });"],
    ["another name", 'const m = l;\nm.push("x");'],
    ["a method that isn't an array's", "l.add(x);"],
    ["returned by a function", "const g = () => l;\ng().push(null);"],
    ["sort", "l.sort().push(null);"],
    ["reverse", "l.reverse();"],
    ["a cast", "(l as any).push(null);"],
    ["a non-null", "l!.push(null);"],
    ["a fallback", "(l || []).push(null);"],
    ["a wrapping list", "[l].forEach((x) => x.push(null));"],
    ["a loop of it", "for (const x of [l]) x.push(null);"],
    ["forEach's list", "l.forEach((d, i, all) => all.push(null));"],
    ["a loop target", "for (l[0] of xs);"],
    ["a pattern", "[l[0]] = [null];"],
    ["a Set", "new Set([l]).forEach((x) => x.push(null));"],
    ["a default", "const g = (x = l) => x.push(null);"],
    ["a tag", "tag`${l}`;"],
    ["a computed call", "l[m](null);"],
    ["an export", "export { l };"],
    ["its length set", "l.length = 4;"],
    ["some's list", "l.some((d, i, all) => all.push(null));"],
    ["reduce's list", "l.reduce((sum, d, i, all) => all.push(null), 0);"],
    ["a reduce starting from it", "l.reduce((all) => all, l).push(null);"],
    ["a reduce giving it", "l.reduce(() => l, 0).push(null);"],
    ["a callback that isn't seen", "l.every(check);"],
    ["a named callback given the list", "const g = (d, i, all) => all.push(null);\nl.every(g);"],
    ["a callback reading arguments", "l.every(function () { arguments[2].push(null); });"],
  ])("%s gets a TODO", (_, change) => {
    const { output, reports } = run(`${header}${change}\n${read}\n`);
    expect(output).toContain(read);
    expect(reports).toHaveLength(1);
  });

  test.each([
    ["push of a date", 'l.push(dayjs(x), l[0].add(1, "day"));'],
    ["spread of its own", "l.push(...l);"],
    [
      "reads",
      "for (const d of l) f(d.year());\nf(l[0], l.length, [...l], l.at(0), l.slice(1), l.filter(Boolean), l.find((d) => d));",
    ],
    [
      "methods that read",
      "l.some(Boolean);\nl.every((d) => d);\nf(l.includes(x), l.indexOf(x), l.lastIndexOf(x), l.findIndex((d) => d), l.findLast((d) => d), l.join(), l.entries(), l.keys(), l.values(), l.concat(x), l.reduce((n, d) => n, 0), l.reduceRight((n, d, i) => n, 0));",
    ],
    ["a callback that is seen", "function g(d) {}\nl.forEach(g);"],
    ["its text", "f(String(l), `${l}`, JSON.stringify(l), JSON.stringify({ l }));"],
    ["its extremes", "f(dayjs.max(l), dayjs.min(l));"],
  ])("with %s it is one of dates", (_, change) => {
    const { output } = run(`${header}${change}\n${read}\n`);
    expect(output).toContain("f(l.map((d) => `${d.toUTCString()}`));");
  });

  test("handed to a JSON replacer it isn't one", () => {
    const { output } = run(`${header}JSON.stringify(l, (k, v) => v.push?.(null));\n${read}\n`);
    expect(output).toContain(read);
  });

  test.each(["l.join()", "String(l)"])("%s stays as written and is named", (text) => {
    const log = join(mkdtempSync(join(tmpdir(), "codemod-")), "log");
    const output = transform(
      { path: "file.ts", source: `${header}f(${text});\n` },
      { jscodeshift: tsx, j: tsx, stats: () => {}, report: () => {} },
      { log }
    );
    expect(output).toContain(`f(${text});`);
    expect(readFileSync(log, "utf8")).toContain(uncheckedText);
  });

  test.each([
    "JSON.stringify(l)",
    "`${l.at(0)}`",
    "`${l.find((d) => d)}`",
    "`${l.findLast((d) => d)}`",
  ])("%s is left to check", (text) => {
    const { output, reports } = run(`${header}f(${text});\n`);
    // NOTE: The text stays as written, with its TODO.
    expect(output).toContain(`f(${text});`);
    expect(reports.length).toBeGreaterThan(0);
  });

  test("its JSON gets a TODO, not a call on null", () => {
    const { output, reports } = run(
      `${header}l.push(null);\nfor (const d of l) f(JSON.stringify({ d }));\n`
    );
    expect(output).toContain("JSON.stringify({ d })");
    expect(reports).toHaveLength(1);
  });
});

describe("a date handed to where it may be written as text or JSON", () => {
  const header = `import dayjs from "dayjs";\nimport type { Dayjs } from "dayjs";\n`;
  // NOTE: The runner of the tests sees no log, so the option is what names the file.
  const named = (body: string): boolean => {
    const log = join(mkdtempSync(join(tmpdir(), "codemod-")), "log");
    transform(
      { path: "file.tsx", source: `${header}${body}\n` },
      { jscodeshift: tsx, j: tsx, stats: () => {}, report: () => {} },
      { log }
    );
    return existsSync(log) && readFileSync(log, "utf8").includes(uncheckedText);
  };

  test.each([
    ["an object in an argument", "res.json({ createdAt: dayjs() });"],
    ["a variable in one", "const at = dayjs();\nres.json({ at });"],
    ["storage", 'localStorage.setItem("k", dayjs());'],
    ["concat of a list", "list.concat(dayjs());"],
    ["join", "[dayjs()].join();"],
    ["encodeURIComponent", "encodeURIComponent(dayjs());"],
    ["a constructor", "new URLSearchParams({ d: dayjs() });"],
    ["a typed value of dates", "export const f = (u: { at: Dayjs }) => res.json(u);"],
    ["a function without types", "const g = (x) => x;\ng(dayjs());"],
    ["a property", "el.value = dayjs();"],
    ["a component's prop", "export const C = () => <Picker value={dayjs()} />;"],
    ["a DOM attribute", "export const C = () => <input value={dayjs()} />;"],
    ["toJSON of what isn't known", "export const f = (o) => [dayjs(), o.at.toJSON()];"],
    ["toLocaleString of it", "export const f = (o) => [dayjs(), o.at.toLocaleString()];"],
  ])("%s names the file", (_, body) => {
    expect(named(body)).toBe(true);
  });

  test.each([
    ["format and diff", 'const d = dayjs();\nf(d.format(), d.diff(dayjs(), "day"), d.year());'],
    ["comparisons", "const d = dayjs();\nexport const f = (x) => [d.isBefore(x), x.isAfter(d)];"],
    ["the factory's own", "const d = dayjs();\nexport const f = () => [dayjs(d), dayjs.utc(d)];"],
    ["a date's own", 'const d = dayjs();\nd.add(1, "day").isSame(d.startOf("day"));'],
    ["a typed function", "const g = (x: Dayjs) => x.year();\ng(dayjs());"],
    ["a list of dates", "const l = [dayjs()];\nl.push(dayjs());\nl.includes(dayjs());"],
    [
      "a state and a ref",
      "const [a, set] = useState(dayjs());\nconst r = useRef(a);\nset(dayjs());\nr.current = a;",
    ],
    ["a typed property", "class A { at: Dayjs;\n  f() { this.at = dayjs(); } }"],
    ["a number made of it", "Math.abs(Number(dayjs()));\nconsole.log(dayjs(), new Date(dayjs()));"],
  ])("%s does not", (_, body) => {
    expect(named(body)).toBe(false);
  });

  test.each([
    ["textContent", "el.textContent = dayjs();", "el.textContent = yuga().toUTCString();"],
    ["concat of a text", '"at ".concat(dayjs());', '"at ".concat(yuga().toUTCString());'],
  ])("%s surely writes text", (_, body, expected) => {
    const { output, reports } = run(`${header}${body}\n`, "file.tsx");
    expect(output).toContain(expected);
    expect(reports).toEqual([]);
  });

  test("dateTime gets a TODO, what Day.js wrote depends on React", () => {
    const body = "export const C = () => <time dateTime={dayjs()} />;";
    const { output, reports } = run(`${header}${body}\n`, "file.tsx");
    expect(output).toContain("<time dateTime={yuga()} />");
    expect(reports).toEqual([expect.stringContaining("React's version")]);
  });

  test("the dates of a yuga imported from yugajs are left", () => {
    const body = `const d = dayjs();
const y = yuga();
export const a = [yuga().toJSON(), yuga().toLocaleString(), y.add(1, "day").toString(), \`\${y}\`, String(yuga())];
export const b = [JSON.stringify({ y, z: yuga.utc() }), y.year, d.toJSON()];`;
    const { output, reports } = run(`${header}import { yuga } from "yugajs";\n${body}\n`);
    expect(output).toContain(
      'export const a = [yuga().toJSON(), yuga().toLocaleString(), y.add(1, "day").toString(), `${y}`, String(yuga())];'
    );
    expect(output).toContain(
      "export const b = [JSON.stringify({ y, z: yuga.utc() }), y.year, d.toISOString()];"
    );
    expect(reports).toEqual([]);
  });

  test("a date that may be missing gets a TODO there", () => {
    const { reports } = run(`${header}export const f = (d?: Dayjs) => (el.textContent = d);\n`);
    expect(reports).toHaveLength(1);
  });

  test.each([
    ["by index", "(r: [Dayjs, Dayjs]) => r[0].toJSON()", "r[0].or(null)?.toISOString() ?? null", 0],
    ["destructured", "([a]: readonly [from: Dayjs, to?: Dayjs]) => `${a}`", "`${a}`", 1],
  ])("a typed tuple is a typed list, %s", (_, body, expected, todo) => {
    const { output, reports } = run(`${header}export const f = ${body};\n`);
    expect(output).toContain(expected);
    expect(reports).toHaveLength(todo);
  });
});

describe("a file with a yuga of yugajs and Day.js's", () => {
  test("uses the configured one for Day.js's, under another name", () => {
    const { output } = run(
      `import dayjs from "dayjs";\nimport { yuga } from "yugajs";\nexport const a = (x) => [\`\${dayjs(x)}\`, dayjs().month(), yuga()];\n`,
      "file.ts",
      { module: "yuga.ts" }
    );
    expect(output).toContain('import { yuga as dayjs } from "./yuga";');
    expect(output).toContain('import { yuga } from "yugajs";');
    expect(output).toContain("`${dayjs(x).toUTCString()}`, dayjs().month - 1, yuga()");
  });
});

describe("a Yuga the file imports from yugajs already", () => {
  test.each(["import type { Yuga }", "import { type Yuga }", "import { yuga, type Yuga }"])(
    "%s: the new one gets a free name",
    (clause) => {
      const source = `import type { Dayjs } from "dayjs";\n${clause} from "yugajs";\nimport dayjs from "dayjs";\nexport const f = (a: Dayjs) => dayjs(a);\n`;
      for (const options of [{}, { module: "src/yuga.ts" }]) {
        const output = migrate(source, "src/file.ts", options);
        expect(output).toContain("Yuga as YugaYuga");
        expect(output).toContain("(a: YugaYuga)");
        expect(output).toContain(`${clause} from "yugajs";`);
      }
    }
  );
});

// NOTE: jscodeshift run on the transform alone gives no module and no `collect`.
describe("without a configured module, nothing is written that a bare yuga throws on", () => {
  const source = `import dayjs from "dayjs";
const d = dayjs(0);
export const out = [
  \`\${d}\`,
  String(d),
  d.toString(),
  d.toLocaleString(),
  d.toLocaleString("x"),
  "".concat(d),
  d.toJSON(),
  JSON.stringify({ d }),
  d.month(),
  d.month(3),
  d.date(2),
  d.quarter(2),
  d.day(1),
  d.day(),
  d.isoWeekday(),
  d.isoWeeksInYear(),
  d.utcOffset(),
  dayjs({ year: 2024, month: 1 }),
  d.add({ days: 1 }),
  d.isValid(),
  dayjs.isDayjs(d),
];
`;

  test("the calls it writes are yugajs's own", async () => {
    // NOTE: The built library: this package doesn't depend on it, and doesn't check its types.
    const library = new URL("../../yugajs/dist/index.js", import.meta.url).href;
    const { yuga } = await import(library);
    const output = migrate(source, "file.ts", {});
    const bareCode = output.replaceAll(/\/\/.*$/gm, "");
    const calls = [...bareCode.matchAll(/\.(\w+)\??\.?\(/g)].map((match) => match[1]!);
    const bare = yuga(0);
    for (const name of new Set(calls)) {
      // NOTE: What is left is the user's own call, under Day.js's name.
      const own = source.includes(`.${name}(`);
      const found = name in bare || name in yuga || name === "stringify";
      expect([name, own || found]).toEqual([name, true]);
    }
    expect(bareCode).not.toContain("toUTCString");
    expect(bareCode).not.toContain(".set(");
    expect(output).toContain("yuga.with(zoneNames)");
    expect(output).toContain("yuga.with(setters)");
  });
});

describe("what a reduce of dates gives", () => {
  const header = `import dayjs from "dayjs";\nconst l = [dayjs()];\n`;
  const named = (body: string): boolean => {
    const log = join(mkdtempSync(join(tmpdir(), "codemod-")), "log");
    transform(
      { path: "file.ts", source: `${header}${body}\n` },
      { jscodeshift: tsx, j: tsx, stats: () => {}, report: () => {} },
      { log, collect: [] }
    );
    return existsSync(log) && readFileSync(log, "utf8").includes(uncheckedText);
  };

  test.each([
    "(a, b) => b, 0",
    '(a, b) => b, ""',
    "(a, b) => (a > b ? a : b), 0",
    "pick, 0",
    "(a, b) => a + b",
    '(a, b) => a + "," + b',
    '(text, d) => text + d, ""',
    '(text, d) => " " + d, "seen:"',
    "(a) => a + 1",
  ])("l.reduce(%s) may be a date: the file is named", (args) => {
    expect(named(`const r = l.reduce(${args});\nf(\`\${r}\`);`)).toBe(true);
    expect(named(`f(JSON.stringify({ r: l.reduceRight(${args}) }));`)).toBe(true);
  });

  test.each([
    "(n, d) => n + d.year(), 0",
    '(s, d) => `n${d.year()}`, ""',
    "(n) => !n, false",
    "(n) => n + 1, 0",
    "(n, d) => n + d.valueOf(), 0",
    '(text) => text + "x", ""',
    "(n, d) => n - d, 0",
  ])("l.reduce(%s) is no date", (args) => {
    expect(named(`const r = l.reduce(${args});\nf(\`\${r}\`);`)).toBe(false);
  });
});
