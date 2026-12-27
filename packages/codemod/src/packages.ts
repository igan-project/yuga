import { readFileSync } from "node:fs";
import { sep } from "node:path";
import type { JSCodeshift, Node } from "jscodeshift";
import type { Install } from "./module.ts";
import { packageImport, packageOf, resolveImport } from "./resolve.ts";
import { specifiersOf } from "./transform.ts";
import { isModule, unwrap, type Wrappers } from "./wrappers.ts";

/**
 * Where the factory a file imports through local modules is set up: a module an earlier run wrote,
 * or the package of the module that imports Day.js itself.
 */
export type Provider = { module: string } | { package: string };

const dayjsSource = /^dayjs(\/esm)?$/;

/**
 * Whether the file imports Day.js itself.
 */
export const importsDayjs = (file: string): boolean =>
  specifiersOf(readFileSync(file, "utf8")).some((specifier) => dayjsSource.test(specifier));

export const providerOf = (
  file: string,
  wrappers: Wrappers,
  given: string | undefined,
  seen = new Set<string>()
): Provider | undefined => {
  seen.add(file);
  for (const specifier of specifiersOf(readFileSync(file, "utf8"))) {
    const target = resolveImport(file, specifier);
    if (target === undefined || seen.has(target)) {
      continue;
    }
    if (isModule(target, given)) {
      return { module: target };
    }
    if ((wrappers[target]?.factory.length ?? 0) === 0) {
      continue;
    }
    if (importsDayjs(target)) {
      return { package: packageOf(target) };
    }
    const further = providerOf(target, wrappers, given, seen);
    if (further) {
      return further;
    }
  }
  return undefined;
};

/**
 * Whether code uses what an addon adds: `true`, `false`, or `undefined` when it can't be told.
 */
type Use = (code: string) => boolean | undefined;

const calls =
  (...names: string[]): Use =>
  (code) =>
    new RegExp(`\\b(?:${names.join("|")})\\s*\\(`).test(code);

/**
 * A plugin of `format` tokens: a literal template tells, any other argument doesn't.
 */
const tokens =
  (token: RegExp): Use =>
  (code) => {
    const templates = [...code.matchAll(/\.format\(\s*(["'`])((?:(?!\1)[^\\])*)\1/g)];
    if (templates.some((match) => token.test(match[2]!.replaceAll(/\[[^\]]*\]/g, "")))) {
      return true;
    }
    return /\.format\(\s*[^\s"'`)]|\.format\(\s*`[^`]*\$\{/.test(code) ? undefined : false;
  };

const uses: Record<string, Use> = {
  advancedFormat: tokens(/Do|Q|kk?|[Xx]|wo|ww?|WW?|gggg|GGGG|z/),
  buddhistEra: tokens(/BB/),
  localizedFormat: tokens(/LTS?|l{1,4}|L{1,4}/),
  customParseFormat: (code) =>
    /[,(]\s*(["'`])[^"'`\n]*(?:YY|DD|HH|MM|mm)[^"'`\n]*\1\s*,?\s*(?:true|false|["'][\w-]+["'])?\s*\)/.test(
      code.replaceAll(/\.format\([^)]*\)/g, "")
    )
      ? true
      : /\b(?:dayjs|utc)\([^()]+,\s*[A-Za-z_$]/.test(code)
        ? undefined
        : false,
  relativeTime: calls("fromNow", "toNow", "from", "to", "humanize"),
  duration: calls("duration"),
  isBetween: calls("isBetween"),
  isToday: calls("isToday", "isTomorrow", "isYesterday"),
  weeks: (code) =>
    calls("week", "weeks", "isoWeek", "isoWeeks", "weekday", "weekYear", "isoWeekYear")(code) ||
    /isoWeeksInYear|["']isoWeeks?["']/.test(code),
  minMax: calls("min", "max"),
  calendar: calls("calendar"),
  dayOfYear: calls("dayOfYear"),
  isLeapYear: calls("isLeapYear"),
  toArray: calls("toArray"),
  toObject: calls("toObject"),
  localeData: calls("localeData", "updateLocale"),
  inputs: (code) =>
    /(?:\bdayjs|\.utc|\.add|\.subtract|\.set)\(\s*[[{]|\bdayjs\(\s*\d+n\b/.test(code),
};

/**
 * The `extend` calls of other packages whose plugins the code of this one uses: Day.js's plugins
 * are global, yuga's addons are those of the package's own module.
 */
export const borrowed = (
  own: readonly Install[],
  others: readonly Install[],
  files: readonly string[]
): Install[] => {
  const code = files.map((file) => readFileSync(file, "utf8")).join("\n");
  const have = new Set(own.map(({ addon }) => addon));
  const found: Install[] = [];
  for (const install of others) {
    const { addon, needed } = install;
    if (addon === undefined || needed || have.has(addon)) {
      continue;
    }
    // NOTE: `zoneNames` and `locales` are in every module already.
    const used = uses[addon]?.(code);
    if (used !== false) {
      have.add(addon);
      found.push(used ? install : { ...install, unsure: true });
    }
  }
  return found;
};

/**
 * Whether one of `files` imports something of the package in `folder`: its setup of Day.js may be
 * what gives them the plugin.
 */
export const importsFrom = (files: readonly string[], folder: string): boolean =>
  files.some((file) =>
    specifiersOf(readFileSync(file, "utf8")).some(
      (specifier) =>
        (resolveImport(file, specifier)?.startsWith(`${folder}${sep}`) ?? false) ||
        packageImport(file, specifier)?.folder === folder
    )
  );

// What the official plugins with no addon add, where it is only methods.
const official: Record<string, string[]> = {
  "dayjs/plugin/isMoment": ["isMoment"],
  "dayjs/plugin/pluralGetSet": [
    "milliseconds",
    "seconds",
    "minutes",
    "hours",
    "days",
    "months",
    "quarters",
    "years",
    "dates",
  ],
};

/**
 * The methods a custom plugin adds to the dates or the factory, read from its source: assignments
 * on the prototype of its second parameter, or on its third. `undefined` when they can't all be
 * read.
 */
export const methodsOf = (
  j: JSCodeshift,
  file: string,
  from: string | undefined
): string[] | undefined => {
  if (from !== undefined && Object.hasOwn(official, from)) {
    return official[from];
  }
  const source = from === undefined ? file : resolveImport(file, from);
  if (source === undefined) {
    return undefined;
  }
  const parser = j.withParser(/\.[cm]?ts$/.test(source) ? "ts" : "tsx");
  const root = parser(readFileSync(source, "utf8"));
  const methods = new Set<string>();
  let unreadable = false;
  root.find(parser.Function).forEach((plugin) => {
    const [, classParameter, factoryParameter] = plugin.node.params;
    const dayjsClass = classParameter?.type === "Identifier" ? classParameter.name : undefined;
    const factory = factoryParameter?.type === "Identifier" ? factoryParameter.name : undefined;
    if (dayjsClass === undefined) {
      return;
    }
    const prototypes = new Set<string>();
    const isPrototype = (node: Node): boolean => {
      const value = unwrap(node);
      if (value.type === "Identifier") {
        return prototypes.has((value as object as { name: string }).name);
      }
      if (value.type !== "MemberExpression") {
        return false;
      }
      const { object, property } = value as object as {
        object: Node;
        property: { name?: string };
      };
      const holder = unwrap(object) as { type: string; name?: string };
      return property.name === "prototype" && holder.name === dayjsClass;
    };
    const isTarget = (node: Node): boolean =>
      isPrototype(node) || (unwrap(node) as { name?: string }).name === factory;
    const body = parser(plugin.node.body);
    body.find(parser.VariableDeclarator).forEach(({ node }) => {
      if (node.id.type === "Identifier" && node.init && isPrototype(node.init)) {
        prototypes.add(node.id.name);
      }
    });
    body.find(parser.AssignmentExpression).forEach(({ node }) => {
      const { left } = node;
      if (left.type !== "MemberExpression" || !isTarget(left.object)) {
        return;
      }
      if (left.computed || left.property.type !== "Identifier") {
        unreadable = true;
      } else {
        methods.add(left.property.name);
      }
    });
    body.find(parser.CallExpression).forEach(({ node }) => {
      const [target, ...rest] = node.arguments;
      const given = node.arguments.some(
        (argument) => argument.type !== "SpreadElement" && isTarget(argument)
      );
      if (!given) {
        return;
      }
      const assigns =
        node.callee.type === "MemberExpression" &&
        node.callee.property.type === "Identifier" &&
        node.callee.property.name === "assign" &&
        target !== undefined;
      for (const added of assigns ? rest : []) {
        const properties = added.type === "ObjectExpression" ? added.properties : [];
        unreadable ||= added.type !== "ObjectExpression";
        for (const property of properties) {
          const key = "key" in property ? (property.key as { name?: string }).name : undefined;
          unreadable ||= key === undefined;
          if (key !== undefined) {
            methods.add(key);
          }
        }
      }
      // NOTE: Anything else handed the prototype may add to it.
      unreadable ||= !assigns;
    });
  });
  return unreadable || methods.size === 0 ? undefined : [...methods];
};
