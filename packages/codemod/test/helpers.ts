import jscodeshift from "jscodeshift";
import { expect } from "vitest";
import { buildModule, header, type Install } from "../src/module.ts";
import transform from "../src/transform.ts";

const count = (text: string): number => text.split("TODO(yuga):").length - 1;

export interface Result {
  /**
   * The new source, `undefined` when the file is left untouched.
   */
  output: string | undefined;
  reports: string[];
}

/**
 * Runs the transform on `source` the way jscodeshift does.
 */
export const run = (
  source: string,
  path = "file.ts",
  // NOTE: As the codemod runs it. `{}` is jscodeshift on the transform alone: no module is written.
  options: { module?: string; collect?: Install[] } = { collect: [] }
): Result => {
  const j = jscodeshift.withParser("tsx");
  const reports: string[] = [];
  const output = transform(
    { path, source },
    {
      jscodeshift: j,
      j,
      stats: () => {},
      report: (message: string) => reports.push(message),
    },
    options
  );
  // NOTE: Every TODO the transform reports is a comment in the output, none is lost with a node.
  if (output !== undefined) {
    expect(count(output) - count(source)).toBe(reports.length);
    // NOTE: A second run changes nothing, over every source of the tests.
    const second = transform(
      { path, source: output },
      { jscodeshift: j, j, stats: () => {}, report: () => {} },
      options.module === undefined && options.collect === undefined
        ? {}
        : { module: options.module, collect: [] }
    );
    expect(second ?? output).toBe(output);
  }
  return { output, reports };
};

/**
 * The output, or the source itself when the file is untouched.
 */
export const migrate = (
  source: string,
  path?: string,
  options?: { module?: string; collect?: Install[] }
): string => run(source, path, options).output ?? source;

/**
 * A module's source without the header comment the codemod writes.
 */
const withoutHeader = (source: string): string => source.replace(`${header}\n`, "");

/**
 * The configured module the `extend` calls of the files make: `[path, source]` pairs.
 */
export const moduleOf = (...files: [string, string][]): string => {
  const collect: Install[] = [];
  for (const [path, source] of files) {
    run(source, path, { collect });
  }
  return withoutHeader(buildModule(collect, "yuga.ts").source);
};

/**
 * Source lines without the leading newline.
 */
export const code = (strings: TemplateStringsArray, ...values: string[]): string =>
  strings.reduce((text, part, index) => text + (values[index - 1] ?? "") + part).replace(/^\n/, "");

/**
 * What every generated module installs first (Day.js core), as the arguments of `with`.
 */
export const core =
  "diff, bounds, conversions, format, get, lenientParse, rfc2822, setters, zoneNames";

/**
 * The `yugajs/addons` import line of a module: the core and `names`, sorted.
 */
export const addonsImport = (...names: string[]): string =>
  `import { ${[...new Set([...core.split(", "), ...names])].toSorted().join(", ")} } from "yugajs/addons";`;
