import jscodeshift from "jscodeshift";
import transform from "../src/transform.ts";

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
export const run = (source: string, path = "file.ts"): Result => {
  const j = jscodeshift.withParser("tsx");
  const reports: string[] = [];
  const output = transform(
    { path, source },
    { jscodeshift: j, j, stats: () => {}, report: (message: string) => reports.push(message) },
    {}
  ) as string | undefined;
  return { output, reports };
};

/**
 * The output, or the source itself when the file is untouched.
 */
export const migrate = (source: string, path?: string): string =>
  run(source, path).output ?? source;

/**
 * Source lines without the leading newline.
 */
export const code = (strings: TemplateStringsArray, ...values: string[]): string =>
  strings.reduce((text, part, index) => text + (values[index - 1] ?? "") + part).replace(/^\n/, "");
