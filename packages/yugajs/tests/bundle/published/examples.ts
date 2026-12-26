/**
 * The TypeScript examples of Markdown files and JSDoc comments, compiled in strict mode against the
 * installed package and run. An example that doesn't import `yuga` gets one with every addon, and
 * the addons it names without importing them.
 *
 * On a folder of Markdown (a documentation site), after `pnpm build`:
 * `YUGA_EXAMPLES_DIR=../site/docs pnpm vitest run --project=bundle
 * tests/bundle/published/examples`
 */
import { execFile } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import ts from "typescript-6.0";
import { errorsOf, program, strict, type Addon, type App } from "./app.js";

export interface Example {
  /**
   * Where it is, `README.md:12`.
   */
  at: string;
  code: string;
}

const fence =
  /^([ \t]*)(`{3,})(?:ts|typescript|tsx|js|javascript)\b[^\n]*\n([\s\S]*?)^\1\2[ \t]*$/gm;
const lineOf = (text: string, index: number) => text.slice(0, index).split("\n").length;

export const markdownExamples = (folder: string, pattern = "**/*.{md,mdx}"): Example[] =>
  globSync(pattern, { cwd: folder })
    .toSorted()
    .flatMap((file) => {
      const text = readFileSync(join(folder, file), "utf8");

      return [...text.matchAll(fence)].map((match) => ({
        at: `${file}:${lineOf(text, match.index)}`,
        code: match[3]!,
      }));
    });

/**
 * Fenced blocks of the doc comments, and the code after an `@example` that has no fence.
 */
export const commentExamples = (folder: string): Example[] =>
  globSync("**/*.d.ts", { cwd: folder })
    .toSorted()
    .flatMap((file) => {
      const text = readFileSync(join(folder, file), "utf8");
      const name = file.replace(/-[0-9a-f]{8}(?=\.d\.ts)/, "");

      return [...text.matchAll(/\/\*\*[\s\S]*?\*\//g)].flatMap((comment) => {
        const body = comment[0].slice(3, -2).replaceAll(/^[ \t]*\* ?/gm, "");
        const fenced = [...body.matchAll(fence)].map((match) => match[3]!);
        const tagged = [...body.matchAll(/@example\b([\s\S]*?)(?=^[ \t]*@[a-z]|(?![\s\S]))/gm)]
          .map((match) => match[1]!)
          .filter((code) => !code.includes("```") && code.trim());

        return [...fenced, ...tagged].map((code) => ({
          at: `${name}:${lineOf(text, comment.index)}`,
          code,
        }));
      });
    });

const completed = (code: string, addons: Addon[]) => {
  // NOTE: An example that makes or imports its own `yuga` is a module as it stands.
  if (/\b(?:const|import\b[^;]*?[{\s])\s*yuga\b(?!\s+as)/.test(code) || /\byuga as \w+/.test(code))
    return `${code}\nexport {};\n`;

  const named = (name: string) => new RegExp(String.raw`(?<![\w$.])${name}(?![\w$])`).test(code);
  const imported = (name: string) =>
    new RegExp(String.raw`(?:import|const|function)\b[^;=]*\b${name}\b`).test(code);

  return [
    `import { yuga as core__${named("defineAddon") && !imported("defineAddon") ? ", defineAddon" : ""} } from "yugajs";`,
    ...addons.map(({ specifier, name }) => `import { ${name} as ${name}__ } from "${specifier}";`),
    ...addons
      .filter(({ name }) => named(name) && !imported(name))
      .map(({ name }) => `const ${name} = ${name}__;`),
    // `base` is the examples' name for core's factory.
    ...(named("base") && !imported("base") ? ["const base = core__;"] : []),
    `const yuga = core__.with(${addons.map(({ name }) => `${name}__`).join(", ")});`,
    code,
    "export {};",
  ].join("\n");
};

// NOTE: Each call writes a folder of its own: a program keeps the files it has read.
let calls = 0;

/**
 * The examples that don't compile or that throw, one line each.
 */
export const failuresOf = async (app: App, examples: Example[], addons: Addon[]) => {
  const failed: string[] = [];
  const runnable: { example: Example; script: string }[] = [];

  // NOTE: As an app's bundler resolves: the README's Day.js imports don't type under `nodenext`.
  const options: ts.CompilerOptions = {
    ...strict,
    lib: ["lib.es2022.d.ts", "lib.esnext.d.ts", "lib.dom.d.ts"],
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  };
  calls++;

  const sources = examples.map((example, i) => {
    const code = completed(example.code, addons);

    const name = `examples/${calls}/${i}.ts`;

    return { example, code, name, file: app.write(name, code) };
  });
  // NOTE: One program for all, each a module of its own. An example that augments yugajs would
  // change the others' types, so each of those has its own.
  const augments = sources.filter(({ code }) => code.includes("declare module"));
  const shared = sources.filter((source) => !augments.includes(source));

  for (const group of [shared, ...augments.map((source) => [source])]) {
    const errors = errorsOf(
      program(
        group.map(({ file }) => file),
        options
      ),
      app
    );

    for (const { example, code, name } of group) {
      const error = errors.find((line) => line.startsWith(`${name} `));

      if (error) failed.push(`${example.at} ${error.slice(error.indexOf("TS"))}`);
      else {
        const { outputText } = ts.transpileModule(code, {
          compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
        });

        // NOTE: An example may leave a timer or a subscription running.
        runnable.push({
          example,
          script: app.write(name.replace(/ts$/, "mjs"), `${outputText}\nprocess.exit(0);\n`),
        });
      }
    }

    // NOTE: An error outside the examples, in the package's declarations or the options.
    failed.push(...errors.filter((line) => !line.startsWith("examples/")));
  }

  let next = 0;
  const worker = async () => {
    while (next < runnable.length) {
      const { example, script } = runnable[next++]!;

      // oxlint-disable-next-line no-await-in-loop -- a worker runs one script at a time.
      await new Promise<void>((resolve) => {
        execFile(process.execPath, [script], { cwd: app.folder }, (error, _, stderr) => {
          if (error)
            failed.push(
              `${example.at} ${/^\w*Error.*$/m.exec(stderr)?.[0] ?? stderr.slice(0, 200)}`
            );

          resolve();
        });
      });
    }
  };

  await Promise.all(Array.from({ length: availableParallelism() }, worker));

  return failed.toSorted();
};
