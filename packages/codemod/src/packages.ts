import { readFileSync } from "node:fs";
import type { Install } from "./module.ts";
import { packageOf, resolveImport } from "./resolve.ts";
import { specifiersOf } from "./transform.ts";
import { isModule, type Wrappers } from "./wrappers.ts";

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
