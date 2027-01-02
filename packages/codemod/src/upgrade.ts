// cspell:ignore quasis
import { readFileSync } from "node:fs";
import type { API, ASTPath, JSCodeshift, Node } from "jscodeshift";
import { annotatedDates } from "./dates.ts";
import { rewriteFields } from "./fields.ts";
import { resolveImport } from "./resolve.ts";
import { bindingOf } from "./transform.ts";
import { dateValues } from "./values.ts";

// NOTE: From yugajs 0.5 to 0.6. The values are followed as for Day.js (`values.ts`) and the field
// calls are rewritten by the same code (`fields.ts`): 0.5 read and set fields as Day.js does.

// NOTE: A structural view of the nodes, the builders check the real ones.
// oxlint-disable-next-line typescript/no-explicit-any
type Loose = any;

export const upgradeGuide = "https://yuga.igan.dev/start/upgrade/";

/**
 * Why a call is listed at the end of the run: it wasn't changed, and may now give another result.
 */
export const reasons = {
  text: "toString() and JSON of dates and intervals are now local time with the offset and the zone",
  "end-of": "endOf() now ends at the last nanosecond, not at .999",
  "all-day": "all-day rules now give plain dates, without a time zone",
  days: "a date without a time in exclude or until now means the whole day",
  "duration-text": 'a duration\'s toLocaleString() is now words ("1 day"), not "P1D"',
  "fraction-format": 'format("SSSS") is now the fraction of a second',
  fraction: "a fraction in add() and subtract() is no longer rounded",
  "parse-format": "parseFormat() now gives null for words it doesn't know",
  "interval-text": "an end without an offset in interval(text) is now in the start's zone",
  numbers:
    "month and weekday numbers were left: nothing else shows this file is 0.5 code, or it has 0.6 code already. If it is 0.5, count its months from 1",
  "factory-locale": "a date given to a factory with a chosen locale now takes the factory's locale",
  "month-names": "your own months and monthsShort are now used next to a day too",
  "object-add": "add() of several units in an object is now one move, months first",
  "format-list": "of a list of formats, the one that reads the whole text now wins",
  "no-such-date": "a date that doesn't exist is now invalid, not rolled over",
  addon: "defineAddon() wasn't converted to the object form: convert it by hand",
  sunday: "if these workingDays are the businessDays addon's, Sunday is 7, not 0",
  "date-key": 'if this object is a duration or is added, its key "date" is now "day"',
  literal: "this looks like a date written for 0.5: if it is one, count its month from 1",
  "input-unknown":
    "if a value given here as a date is an object or array that wasn't rewritten, count its month from 1",
  member: "may be an object or array",
  "date-unit": 'if this is a date: 0.6 has no "date" unit, write "day"',
  "unit-unknown":
    'if this is a date: "month" counts from 1 in 0.6, and "day" is the day of the month',
  "duration-options":
    "a duration's toLocaleString(options) takes the locale first: pass undefined before the options",
} as const;

export type Reason = keyof typeof reasons;

export interface Upgraded {
  /**
   * The new source, `undefined` when the file is left untouched.
   */
  output: string | undefined;
  listed: { reason: Reason; line: number }[];
  /**
   * The lines of the TODO comments added.
   */
  todos: { line: number; message: string }[];
  /**
   * The addons the new code calls.
   */
  needs: Set<string>;
}

const nameOf = (node: Loose): string | undefined =>
  node?.type === "Identifier" ? node.name : undefined;
const textOf = (node: Loose): string | undefined =>
  node?.type === "StringLiteral" || (node?.type === "Literal" && typeof node.value === "string")
    ? node.value
    : node?.type === "TemplateLiteral" && node.expressions.length === 0
      ? node.quasis[0]?.value.cooked // cspell:disable-line
      : undefined;
const numberOf = (node: Loose): number | undefined =>
  (node?.type === "NumericLiteral" || node?.type === "Literal") && typeof node.value === "number"
    ? node.value
    : undefined;
const isMember = (node: Loose): boolean =>
  node?.type === "MemberExpression" || node?.type === "OptionalMemberExpression";
const isCall = (node: Loose): boolean =>
  node?.type === "CallExpression" || node?.type === "OptionalCallExpression";
// NOTE: An expression that can be written twice: no call.
const isStable = (node: Loose): boolean =>
  node.type === "Identifier" ||
  node.type === "ThisExpression" ||
  (isMember(node) && !node.computed && isStable(node.object));
// NOTE: An expression without what only types it.
const bare = (node: Loose): Loose =>
  /^(TS(As|Satisfies|NonNull|TypeAssertion)|Parenthesized)Expression$|^TSTypeAssertion$/.test(
    node?.type ?? ""
  )
    ? bare(node.expression)
    : node;
// NOTE: The types whose values have no month of their own to count.
const plainType = (j: JSCodeshift, type: Loose): boolean =>
  type.type === "TSUnionType"
    ? type.types.every((each: Loose) => plainType(j, each))
    : /^(string|number|bigint|null|undefined|Date|Temporal\.\w+|(yuga\.)?(Yuga|Duration|Interval)(\.\w+)?|["'\d].*)$/.test(
        j(type).toSource()
      );
const isLiteralDate = (node: Loose): boolean => /^(Object|Array)Expression$/.test(node?.type ?? "");
const isProperty = (node: Loose): boolean =>
  node?.type === "ObjectProperty" || node?.type === "Property";
const keyOf = (property: Loose): string | undefined =>
  isProperty(property) && !property.computed
    ? (nameOf(property.key) ?? textOf(property.key))
    : undefined;

/**
 * Whether the ISO 8601 text names a day its month doesn't have.
 */
const noSuchDate = (text: string | undefined): boolean => {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})($|[T ])/.exec(text ?? "") ?? [];
  if (year === undefined) {
    return false;
  }
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day);
};

const librarySource = /^yugajs($|\/)/;
// NOTE: Gone in 0.6, which has "D" and "day".
const dateUnit = /^dates?$/i;
// NOTE: Where the methods of a date, a duration and an interval take a unit.
const unitAt: Readonly<Record<string, number>> = {
  startOf: 0,
  endOf: 0,
  get: 0,
  set: 0,
  as: 0,
  length: 0,
  add: 1,
  subtract: 1,
  diff: 1,
  isSame: 1,
  isBefore: 1,
  isAfter: 1,
  isSameOrBefore: 1,
  isSameOrAfter: 1,
  contains: 1,
  isBetween: 2,
};
// NOTE: The methods that take dates, beside the comparisons `fields.ts` knows.
const dateArguments: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  date: {
    isSame: 1,
    isBefore: 1,
    isAfter: 1,
    isSameOrBefore: 1,
    isSameOrAfter: 1,
    isBetween: 2,
    diff: 1,
    from: 1,
    to: 1,
    calendar: 1,
    preciseDiff: 1,
    businessDiff: 1,
  },
  interval: { contains: 1, isBefore: 1, isAfter: 1, withStart: 1, withEnd: 1, splitAt: Infinity },
  recurrence: {
    between: 2,
    move: 2,
    next: 1,
    previous: 1,
    contains: 1,
    cancel: 1,
    iterate: 1,
    duration: 1,
  },
};
const dateOnly = /^\s*\d{4}-?\d{2}-?\d{2}\s*$/;

// NOTE: The methods of a factory that give a factory.
const isFactoryMethod = (callee: Loose): boolean =>
  isMember(callee) && /^(with|locale|define|default)$/.test(nameOf(callee.property) ?? "");

/**
 * What a chain of factory methods starts at: `base` of `base.with(a).locale("fr")`.
 */
const chainRoot = (node: Loose): string | undefined => {
  let current = node;
  while (current && current.type !== "Identifier") {
    if (isCall(current) && isFactoryMethod(current.callee)) {
      current = current.callee.object;
    } else if (isMember(current) && nameOf(current.property) === "tz") {
      current = current.object;
    } else if (/^TS(As|Satisfies|NonNull)Expression$/.test(current.type)) {
      current = current.expression;
    } else {
      return undefined;
    }
  }
  return current?.name;
};

/**
 * Follows the local modules of a run: which of their exports is a yuga factory, and which a `Yuga`
 * type.
 */
export const localModules = (j: JSCodeshift) => {
  const programs = new Map<string, Loose[]>();
  const program = (file: string): Loose[] => {
    let body = programs.get(file);
    if (body === undefined) {
      try {
        const parser = j.withParser(/\.[cm]?ts$/.test(file) ? "ts" : "tsx");
        body = (parser(readFileSync(file, "utf8")).find(parser.Program).nodes()[0] as Loose).body;
      } catch {
        body = [];
      }
      programs.set(file, body!);
    }
    return body!;
  };

  const find = (file: string, name: string, type: boolean, seen: Set<string>): boolean => {
    const key = `${file}:${name}:${type}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    const body = program(file);
    const from = (specifier: string, imported: string): boolean => {
      if (specifier === "yugajs") {
        return imported === (type ? "Yuga" : "yuga");
      }
      const target = resolveImport(file, specifier);
      return target !== undefined && find(target, imported, type, seen);
    };
    const local = (id: string): boolean => {
      for (const statement of body) {
        if (statement.type === "ImportDeclaration") {
          for (const item of statement.specifiers ?? []) {
            if (item.local?.name === id && item.type !== "ImportNamespaceSpecifier") {
              const imported = item.type === "ImportSpecifier" ? nameOf(item.imported)! : "default";
              return from(String(statement.source.value), imported);
            }
          }
        }
        const declaration = statement.declaration ?? statement;
        if (type && declaration.type === "TSTypeAliasDeclaration" && declaration.id.name === id) {
          const reference = declaration.typeAnnotation;
          // NOTE: `yuga.Of<typeof yuga>["Yuga"]`, what the codemod's module writes.
          if (reference.type === "TSIndexedAccessType") {
            return reference.indexType.literal?.value === "Yuga";
          }
          const named = reference.typeName?.right?.name ?? reference.typeName?.name;
          return (
            named === "Yuga" ||
            (named === "ReturnType" &&
              (reference.typeParameters ?? reference.typeArguments)?.params[0]?.type ===
                "TSTypeQuery")
          );
        }
        if (!type && declaration.type === "VariableDeclaration") {
          for (const declarator of declaration.declarations) {
            if (declarator.id.name === id && declarator.init) {
              const root = chainRoot(declarator.init);
              return root !== undefined && root !== id && local(root);
            }
          }
        }
      }
      return false;
    };
    for (const statement of body) {
      if (statement.type === "ExportAllDeclaration" && name !== "default") {
        if (from(String(statement.source.value), name)) {
          return true;
        }
      } else if (statement.type === "ExportDefaultDeclaration" && name === "default") {
        const root = chainRoot(statement.declaration);
        return root !== undefined && local(root);
      } else if (statement.type === "ExportNamedDeclaration") {
        for (const item of statement.specifiers ?? []) {
          if ((item.exported.name ?? item.exported.value) === name) {
            return statement.source
              ? from(String(statement.source.value), item.local.name)
              : local(item.local.name);
          }
        }
        const declared = statement.declaration;
        if (
          declared?.id?.name === name ||
          declared?.declarations?.some((each: Loose) => each.id.name === name)
        ) {
          return local(name);
        }
      }
    }
    return false;
  };

  // NOTE: The declaration of an exported value, followed through re-exports.
  const declared = (file: string, name: string, seen: Set<string>): Loose => {
    if (seen.has(`${file}:${name}`)) {
      return undefined;
    }
    seen.add(`${file}:${name}`);
    const from = (source: Loose, imported: string): Loose => {
      const target = resolveImport(file, String(source.value));
      return target === undefined ? undefined : declared(target, imported, seen);
    };
    for (const statement of program(file)) {
      for (const each of statement.declaration?.declarations ?? []) {
        if (each.id.name === name) {
          // NOTE: A `let` can be given anything later.
          each.mutableExport = statement.declaration.kind !== "const";
          return each;
        }
      }
      for (const item of statement.type === "ExportNamedDeclaration" ? statement.specifiers : []) {
        if ((item.exported.name ?? item.exported.value) === name) {
          return statement.source
            ? from(statement.source, item.local.name)
            : program(file)
                .flatMap((other: Loose) => other.declarations ?? [])
                .find((other: Loose) => other.id.name === item.local.name);
        }
      }
      if (statement.type === "ExportAllDeclaration") {
        const found = from(statement.source, name);
        if (found) {
          return found;
        }
      }
    }
    return undefined;
  };

  const passes = (file: string, specifier: string, name: string, type = false): boolean => {
    if (librarySource.test(specifier)) {
      return specifier === "yugajs" && name === (type ? "Yuga" : "yuga");
    }
    const target = resolveImport(file, specifier);
    return target !== undefined && find(target, name, type, new Set());
  };

  // NOTE: The interface or type alias `name` of the module with this `body`, and its file.
  const shape = (
    file: string,
    body: Loose[],
    name: string,
    seen = new Set<string>()
  ): [Loose, string] | undefined => {
    const from = (source: Loose, imported: string): [Loose, string] | undefined => {
      const target = resolveImport(file, String(source.value));
      const key = `${target}:${imported}`;
      return target === undefined || seen.has(key)
        ? undefined
        : shape(target, program(target), imported, seen.add(key));
    };
    for (const statement of body) {
      const declaration = statement.declaration ?? statement;
      if (
        /^TS(Interface|TypeAlias)Declaration$/.test(declaration.type) &&
        declaration.id.name === name
      ) {
        return [declaration, file];
      }
      for (const item of statement.specifiers ?? []) {
        const local = item.local?.name;
        const exported = item.exported?.name ?? local;
        if (statement.type === "ImportDeclaration" && local === name) {
          return from(statement.source, item.imported?.name ?? "default");
        }
        if (statement.type === "ExportNamedDeclaration" && statement.source && exported === name) {
          return from(statement.source, local);
        }
      }
      if (statement.type === "ExportAllDeclaration") {
        const found = from(statement.source, name);
        if (found) {
          return found;
        }
      }
    }
    return undefined;
  };

  return Object.assign(passes, {
    shape,
    shapeOf: (file: string, name: string) => shape(file, program(file), name),
    value: (file: string, specifier: string, name: string): Loose => {
      const target = resolveImport(file, specifier);
      return target === undefined ? undefined : declared(target, name, new Set());
    },
  });
};

const count = (text: string, call: RegExp): number => text.match(call)?.length ?? 0;

const bodies = /^(Program|BlockStatement|TSModuleBlock|StaticBlock|SwitchCase)$/;

/**
 * Upgrades one file from yugajs 0.5 to 0.6. A second run changes nothing: where it would, the
 * numbers are listed and left, marked with a TODO.
 *
 * @param passes - Which exports of local modules are yugajs's, from {@link localModules}.
 * @param addons - The addons the run's files import from yugajs.
 */
export const upgrade = (
  file: { path: string; source: string },
  api: Pick<API, "jscodeshift">,
  passes: ReturnType<typeof localModules>,
  addons: ReadonlySet<string> = new Set()
): Upgraded => {
  const result = once(file, api, passes, addons, false);
  // NOTE: A number doesn't say whether it was counted anew: what a second run reads must.
  const again =
    result.output !== undefined &&
    once({ path: file.path, source: result.output }, api, passes, addons, false).output;
  return again ? once(file, api, passes, addons, true) : result;
};

/**
 * One pass of {@link upgrade}, with `leave` the numbers aren't counted anew.
 */
const once = (
  file: { path: string; source: string },
  api: Pick<API, "jscodeshift">,
  passes: ReturnType<typeof localModules>,
  addons: ReadonlySet<string>,
  leave: boolean
): Upgraded => {
  const result: Upgraded = { output: undefined, listed: [], todos: [], needs: new Set() };
  // NOTE: Cheap exit: what imports nothing has no factory.
  if (!file.source.includes("import") && !file.source.includes("yugajs/locale/range")) {
    return result;
  }
  const j: JSCodeshift = /\.[cm]?ts$/.test(file.path)
    ? api.jscodeshift.withParser("ts")
    : api.jscodeshift.withParser("tsx");
  const root = j(file.source);
  let changed = false;
  const change = (): void => {
    changed = true;
  };
  const paths = (type: Loose): ASTPath<Node>[] => root.find(type).paths();
  // NOTE: What is listed, with the literal it is about: one that is rewritten drops out.
  const noted: { reason: Reason; line: number; value: Loose }[] = [];
  const list = (path: ASTPath<Node>, reason: Reason, value?: Loose): void => {
    // NOTE: A node a rewrite printed anew has no place, what is around it does.
    let placed: Loose = path;
    while (placed.parent && !placed.node.loc) {
      placed = placed.parent;
    }
    const line = placed.node.loc?.start.line ?? 0;
    noted.push({ reason, line, value });
  };

  // --- What is yugajs's ------------------------------------------------------------------------

  const programScope = (paths(j.Program)[0] as Loose).scope;
  const bindings = new Map<string, Set<Loose>>();
  const bind = (name: string, scope: Loose): void => {
    bindings.set(name, (bindings.get(name) ?? new Set()).add(scope));
  };
  // NOTE: The names imported from yugajs, by what they are imported as.
  const fromYugajs = new Map<string, string>();
  // NOTE: A re-export or an `import()` of a pack has no import declaration.
  let uses = /["'`]yugajs\/locale\/range\//.test(file.source);
  for (const { node } of paths(j.ImportDeclaration) as Loose[]) {
    const source = String(node.source.value);
    uses ||= librarySource.test(source);
    for (const item of node.specifiers ?? []) {
      const imported =
        item.type === "ImportSpecifier"
          ? nameOf(item.imported)
          : item.type === "ImportDefaultSpecifier"
            ? "default"
            : undefined;
      if (imported === undefined) {
        continue;
      }
      if (librarySource.test(source)) {
        fromYugajs.set(item.local.name, imported);
      }
      // NOTE: A component often takes only the type of the module's dates.
      uses ||= !librarySource.test(source) && passes(file.path, source, imported, true);
      if (passes(file.path, source, imported)) {
        uses = true;
        bind(item.local.name, programScope);
        fromYugajs.set(item.local.name, "yuga");
      }
    }
  }
  if (!uses) {
    return result;
  }
  const isFactory = (path: ASTPath<Node>, name: string): boolean =>
    bindings.get(name)?.has((path as Loose).scope.lookup(name)) ?? false;
  const defines = (paths(j.CallExpression) as Loose[]).filter(
    ({ node }) => fromYugajs.get(nameOf(node.callee) ?? "") === "defineAddon"
  );
  // NOTE: The third parameter of an addon is its factory.
  for (const path of defines) {
    const fn = path.get("arguments", 0);
    const factory = nameOf(fn.value?.params?.[2]);
    if (factory) {
      bind(factory, fn.scope.lookup(factory));
    }
  }
  for (let grew = true; grew;) {
    grew = false;
    for (const path of paths(j.VariableDeclarator) as Loose[]) {
      const { id, init } = path.node;
      const name = nameOf(id);
      const from = init && chainRoot(init);
      if (name && from && isFactory(path, from)) {
        const scope = path.scope.lookup(name);
        if (!bindings.get(name)?.has(scope)) {
          bind(name, scope);
          grew = true;
        }
      }
    }
  }

  // NOTE: Syntax only 0.5 has.
  let removed = false;
  // NOTE: A path only 0.6 has, as it was written: the ones renamed here are 0.5's.
  let datePack = false;

  // --- Imports and types -----------------------------------------------------------------------

  for (const path of paths(j.Node) as Loose[]) {
    const { node } = path;
    if (node.type.endsWith("Literal") && typeof node.value === "string") {
      if (/^yugajs\/locale\/range(\/|$)/.test(node.value)) {
        node.value = node.value.replace("/locale/range", "/locale/date");
        // NOTE: Printed anew, the parser keeps the old text.
        path.replace(Object.assign(j.stringLiteral(node.value), { comments: node.comments }));
        change();
        removed = true;
      } else if (node.value.startsWith("yugajs/locale/date/")) {
        datePack = true;
      }
    } else if (node.type === "TemplateLiteral") {
      // NOTE: import(`yugajs/locale/range/${language}`).
      const start = node.quasis[0].value.raw as string;
      if (start.startsWith("yugajs/locale/range/")) {
        const text = start.replace("/locale/range", "/locale/date");
        const [, ...rest] = node.quasis;
        const renamed = j.templateLiteral(
          [j.templateElement({ cooked: text, raw: text }, rest.length === 0), ...rest],
          node.expressions
        );
        path.replace(Object.assign(renamed, { comments: node.comments }));
        change();
        removed = true;
      } else if (start.startsWith("yugajs/locale/date/")) {
        datePack = true;
      }
    } else if (node.type === "TSQualifiedName") {
      let head = node.left;
      while (head.type === "TSQualifiedName") {
        head = head.left;
      }
      const imported = fromYugajs.get(head.name);
      const right = node.right.name;
      const last = node.left.right?.name ?? fromYugajs.get(node.left.name);
      if (imported === "yuga" && right === "RangePack") {
        node.right = j.identifier("DatePack");
        change();
        removed = true;
      } else if (right === "Valid" && /^(Yuga|Duration|Interval|Recurrence)$/.test(last ?? "")) {
        path.replace(node.left);
        change();
        removed = true;
      }
    }
  }

  const program = root.find(j.Program).nodes()[0]!;
  const annotated = annotatedDates(
    program,
    (specifier, name) =>
      !librarySource.test(specifier) && passes(file.path, specifier, name, true)
        ? { date: true, other: false, nullish: false }
        : undefined,
    {
      from: (source) => source === "yugajs",
      type: "Yuga",
      // NOTE: `ReturnType<typeof yuga>`, a valid date of the factory in 0.5.
      also: (reference: Loose) => {
        const query = (reference.typeParameters ?? reference.typeArguments)?.params[0];
        return (
          reference.typeName.name === "ReturnType" &&
          query?.type === "TSTypeQuery" &&
          bindings.has(query.exprName.name)
        );
      },
    }
  );
  const values = dateValues({
    j,
    root,
    annotated,
    isFactory,
    isYugajs: () => false,
    methods: new Set(),
  });

  // --- defineAddon's `this` --------------------------------------------------------------------

  // NOTE: The functions put on a class's prototype in an addon: their `this` is a date.
  const methodsOfDates = new Set<object>();
  for (const { node } of defines) {
    j(node)
      .find(j.AssignmentExpression)
      .forEach((path: Loose) => {
        const { left, right } = path.node;
        if (
          isMember(left) &&
          isMember(left.object) &&
          nameOf(left.object.property) === "prototype"
        ) {
          methodsOfDates.add(right);
        }
      });
  }
  const isThisDate = (path: ASTPath<Node>): boolean => {
    for (let current: ASTPath<Node> | null = path; current; current = current.parent) {
      const { type } = current.node;
      if (methodsOfDates.has(current.node)) {
        return type === "FunctionExpression";
      }
      if (type === "FunctionExpression" || type === "FunctionDeclaration") {
        return false;
      }
    }
    return false;
  };
  const isDate = (path: ASTPath<Node>, node: Loose): boolean => {
    if (node.type === "ThisExpression") {
      return isThisDate(path);
    }
    const value = values.possible(path, node, true);
    return value.date && !value.other;
  };
  const isMixed = (path: ASTPath<Node>, node: Loose): boolean => {
    const value = values.possible(path, node, true);
    return value.date && value.other;
  };

  // --- Durations, intervals and rules ----------------------------------------------------------

  type Kind = "duration" | "interval" | "recurrence";
  const typeKinds: Record<string, Kind> = {
    Duration: "duration",
    Interval: "interval",
    Recurrence: "recurrence",
  };
  const kindOf = (path: ASTPath<Node>, node: Loose, seen = new Set<object>()): Kind | undefined => {
    if (/^(TSNonNull|Parenthesized|TSAs|TSSatisfies)Expression$/.test(node.type)) {
      return kindOf(path, node.expression, seen);
    }
    if (isCall(node) && isMember(node.callee)) {
      const name = nameOf(node.callee.property) ?? "";
      if (isFactory(path, nameOf(node.callee.object) ?? "")) {
        return name === "duration" || name === "interval" || name === "recurrence"
          ? name
          : undefined;
      }
      // NOTE: The methods that give another of the same kind.
      return /^(locale|withStart|withEnd|with|cancel|move|add|subtract|abs|tz|clone)$/.test(name)
        ? kindOf(path, node.callee.object, seen)
        : undefined;
    }
    // NOTE: A property of the class: `this.span`.
    if (
      isMember(node) &&
      node.object.type === "ThisExpression" &&
      !node.computed &&
      nameOf(node.property) !== undefined
    ) {
      let up: Loose = path;
      while (up && up.node.type !== "ClassBody") {
        up = up.parent;
      }
      const member = up?.node.body.find(
        (each: Loose) => nameOf(each.key) === nameOf(node.property)
      );
      const type = member?.typeAnnotation?.typeAnnotation?.typeName;
      if (type !== undefined) {
        return typeKinds[(type.right ?? type).name];
      }
      return member?.value ? kindOf(up, member.value, seen) : undefined;
    }
    if (node.type !== "Identifier") {
      return undefined;
    }
    const binding: Loose = bindingOf(path, node.name);
    if (binding === undefined || seen.has(binding.node)) {
      return undefined;
    }
    seen.add(binding.node);
    const type = binding.node.typeAnnotation?.typeAnnotation?.typeName;
    if (type !== undefined) {
      return typeKinds[(type.right ?? type).name];
    }
    const declarator = binding.parent?.node;
    return declarator?.type === "VariableDeclarator" && declarator.init
      ? kindOf(binding.parent, declarator.init, seen)
      : undefined;
  };

  // --- Declared types ----------------------------------------------------------------------------

  // NOTE: A type, and the file that the names in it are read in.
  type Typed = { type: Loose; file: string };
  const declaredType = (node: Loose): Typed | undefined => {
    const type = node?.typeAnnotation?.typeAnnotation;
    return type ? { type, file: file.path } : undefined;
  };
  const named = ({ type, file: at }: Typed): [Loose, string] | undefined => {
    const name = nameOf(type.typeName ?? type.expression);
    if (name === undefined) {
      return undefined;
    }
    // NOTE: The source of this file may differ from what is on disk.
    return at === file.path
      ? passes.shape(at, (paths(j.Program)[0] as Loose).node.body, name)
      : passes.shapeOf(at, name);
  };
  const absent = /^TS(Null|Undefined)Keyword$/;
  // NOTE: Whether no value of the type is an object or array with a month of its own.
  const isPlain = (typed: Typed, seen = new Set<Loose>()): boolean => {
    const { type } = typed;
    if (type.type === "TSUnionType") {
      return type.types.every((each: Loose) => isPlain({ ...typed, type: each }, seen));
    }
    if (type.type === "TSParenthesizedType") {
      return isPlain({ ...typed, type: type.typeAnnotation }, seen);
    }
    if (plainType(j, type)) {
      return true;
    }
    const found = type.type === "TSTypeReference" ? named(typed) : undefined;
    if (found?.[0].type !== "TSTypeAliasDeclaration" || seen.has(found[0])) {
      return false;
    }
    seen.add(found[0]);
    return isPlain({ type: found[0].typeAnnotation, file: found[1] }, seen);
  };
  // NOTE: The type of the property `key`.
  const propertyOf = (typed: Typed, key: string, seen = new Set<Loose>()): Typed | undefined => {
    const { type } = typed;
    if (seen.has(type)) {
      return undefined;
    }
    seen.add(type);
    const of = (each: Loose): Typed | undefined => propertyOf({ ...typed, type: each }, key, seen);
    if (type.type === "TSTypeLiteral" || type.type === "TSInterfaceDeclaration") {
      const own = (type.members ?? type.body.body).find(
        (each: Loose) =>
          each.type === "TSPropertySignature" && (nameOf(each.key) ?? textOf(each.key)) === key
      );
      const found = own?.typeAnnotation?.typeAnnotation;
      if (found) {
        return { ...typed, type: found };
      }
      return (type.extends ?? []).map(of).find(Boolean);
    }
    if (type.type === "TSTypeAliasDeclaration" || type.type === "TSParenthesizedType") {
      return of(type.typeAnnotation);
    }
    if (type.type === "TSIntersectionType") {
      return type.types.map(of).find(Boolean);
    }
    if (type.type === "TSUnionType") {
      const all: (Typed | undefined)[] = type.types
        .filter((each: Loose) => !absent.test(each.type))
        .map(of);
      return all.includes(undefined) ? undefined : (all.find((each) => !isPlain(each!)) ?? all[0]);
    }
    const name = nameOf(type.typeName ?? type.expression) ?? "";
    const [argument] = (type.typeParameters ?? type.typeArguments)?.params ?? [];
    if (argument && /^(Readonly|Partial|Required|NonNullable|Pick|Omit)$/.test(name)) {
      return of(argument);
    }
    const found = named(typed);
    return found ? propertyOf({ type: found[0], file: found[1] }, key, seen) : undefined;
  };
  const elementOf = (typed: Typed | undefined): Typed | undefined => {
    let type = typed?.type;
    if (type?.type === "TSTypeOperator") {
      type = type.typeAnnotation;
    }
    if (type?.type === "TSArrayType") {
      return { file: typed!.file, type: type.elementType };
    }
    const [argument] = (type?.typeParameters ?? type?.typeArguments)?.params ?? [];
    return argument && /^(Array|ReadonlyArray)$/.test(nameOf(type?.typeName) ?? "")
      ? { file: typed!.file, type: argument }
      : undefined;
  };
  // NOTE: The declared type of a name or a property, `undefined` where none is written.
  const typeOf = (path: Loose, node: Loose, seen = new Set<Loose>()): Typed | undefined => {
    if (node.type === "TSAsExpression" || node.type === "TSSatisfiesExpression") {
      return { file: file.path, type: node.typeAnnotation };
    }
    if (isMember(node)) {
      const key = nameOf(node.property);
      if (node.object.type === "ThisExpression") {
        let up: Loose = path;
        while (up && up.node.type !== "ClassBody") {
          up = up.parent;
        }
        return declaredType(up?.node.body.find((each: Loose) => nameOf(each.key) === key));
      }
      const object = typeOf(path, node.object, seen);
      if (node.computed) {
        return elementOf(object);
      }
      return object && key !== undefined ? propertyOf(object, key) : undefined;
    }
    if (node.type !== "Identifier") {
      return undefined;
    }
    const binding: Loose = bindingOf(path, node.name);
    return binding ? bound(binding, seen) : undefined;
  };
  // NOTE: The declared type of the name or pattern at `at`.
  const bound = (at: Loose, seen: Set<Loose>): Typed | undefined => {
    const { node } = at;
    if (seen.has(node)) {
      return undefined;
    }
    seen.add(node);
    if (node.typeAnnotation) {
      return declaredType(node);
    }
    let up: Loose = at.parent;
    if (up?.node.type === "AssignmentPattern") {
      up = up.parent;
    }
    const parent = up?.node;
    if (isProperty(parent) && up.parent.node.type === "ObjectPattern") {
      const object = bound(up.parent, seen);
      const key = keyOf(parent);
      return object && key !== undefined ? propertyOf(object, key) : undefined;
    }
    if (parent?.type === "VariableDeclarator") {
      const loop = up.parent.parent.node;
      if (loop.type === "ForOfStatement") {
        return elementOf(typeOf(up, loop.right, seen));
      }
      return parent.init ? typeOf(up, parent.init, seen) : undefined;
    }
    // NOTE: `rows.map((row) => ...)`.
    const fn = at.parent;
    const call = fn?.parent?.node;
    return isCall(call) &&
      isMember(call.callee) &&
      fn.node.params?.[0] === node &&
      /^(map|forEach|filter|flatMap|some|every|find|findIndex)$/.test(
        nameOf(call.callee.property) ?? ""
      )
      ? elementOf(typeOf(fn.parent, call.callee.object, seen))
      : undefined;
  };
  const isPlainList = (path: Loose, node: Loose): boolean => {
    const element = elementOf(typeOf(path, node));
    return element !== undefined && isPlain(element);
  };

  // --- What takes dates --------------------------------------------------------------------------

  // NOTE: Lists what can't be followed, `member` where it is a property.
  type Unsure = (member?: boolean) => void;
  const isBranching = (node: Loose): boolean =>
    /^(Conditional|Logical)Expression$/.test(node?.type ?? "");
  // NOTE: A const of the file that is an object or an array, and read by nothing else: not exported,
  // and an argument of the calls that take it wherever it is named.
  const written = (path: Loose, node: Loose, unsure?: Unsure, branches = false): Loose => {
    if (node?.type !== "Identifier") {
      return isLiteralDate(bare(node)) ? bare(node) : undefined;
    }
    const binding: Loose = bindingOf(path, node.name);
    const declarator = binding?.parent;
    const init = bare(declarator?.node.init);
    const own =
      (isLiteralDate(init) || (branches && isBranching(init))) &&
      declarator.parent.node.kind === "const" &&
      declarator.parent.parent.node.type !== "ExportNamedDeclaration" &&
      root
        .find(j.Identifier, { name: node.name })
        .paths()
        .every((other: Loose) => {
          let at = other;
          while (/^TS(As|Satisfies|NonNull)Expression$/.test(at.parent.node.type)) {
            at = at.parent;
          }
          // NOTE: `[businessDays, config]`.
          if (at.parent.node.type === "ArrayExpression") {
            at = at.parent;
          }
          const parent = at.parent.node;
          return (
            other.node === binding.node ||
            (isMember(parent) && parent.property === other.node && !parent.computed) ||
            (isProperty(parent) && parent.key === other.node && parent.value !== other.node) ||
            bindingOf(other, node.name)?.node !== binding.node ||
            (isCall(parent) &&
              isMember(parent.callee) &&
              /^(recurrence|interval|with|define|max|min|median)$/.test(
                nameOf(parent.callee.property) ?? ""
              ))
          );
        });
    if (!own) {
      unsure?.();
    }
    return own ? init : undefined;
  };

  // NOTE: Whether `node` is written as an object or array, here or in a const.
  const isObjectOfFile = (path: Loose, node: Loose): boolean =>
    isLiteralDate(bare(node)) ||
    (node.type === "Identifier" &&
      isLiteralDate(bare(bindingOf(path, node.name)?.parent?.node.init)));

  /**
   * All that the call at `path` reads as dates, the positions that take a `yuga.Parsable`.
   */
  const datesOf = (path: Loose, unsure?: Unsure): Loose[] => {
    const { callee } = path.node;
    const args: Loose[] = path.node.arguments;
    if (callee.type === "Identifier") {
      return isFactory(path, callee.name) ? args.slice(0, 1).map(bare) : [];
    }
    if (isCall(callee) && isFactoryMethod(callee.callee)) {
      // NOTE: `base.with(inputs)(value)`: the factory has no name to follow.
      if (bindings.has(chainRoot(callee) ?? "") && args.length > 0) {
        unsure?.();
      }
      return [];
    }
    if (!isMember(callee) || callee.computed) {
      return [];
    }
    const name = nameOf(callee.property) ?? "";
    const found: Loose[] = [];
    // NOTE: The value of a position that takes a list: each branch is read as the position is, and
    // what is no list goes to `other`.
    const listOf = (
      given: Loose,
      each: (item: Loose) => void,
      other: (leaf: Loose) => void,
      seen = new Set<Loose>()
    ): void => {
      const node = bare(given);
      const read = (next: Loose): void => listOf(next, each, other, seen);
      if (node.type === "ConditionalExpression") {
        read(node.consequent);
        read(node.alternate);
      } else if (node.type === "LogicalExpression") {
        // NOTE: `a && b` gives `a` only where it is empty.
        if (node.operator !== "&&") {
          read(node.left);
        }
        read(node.right);
      } else if (node.type === "ArrayExpression") {
        node.elements.filter(Boolean).forEach(each);
      } else {
        const init =
          node.type === "Identifier"
            ? bare(bindingOf(path, node.name)?.parent?.node.init)
            : undefined;
        if (init?.type !== "ArrayExpression" && !isBranching(init)) {
          other(node);
        } else if (!seen.has(init)) {
          seen.add(init);
          const own = written(path, node, unsure, true);
          if (own) {
            read(own);
          }
        }
      }
    };
    // NOTE: The entries of an object of options, `false` when it has none of the keys.
    const entriesOf = (node: Loose, keys: RegExp): boolean => {
      const object = written(path, node, unsure);
      let has = false;
      for (const each of object?.type === "ObjectExpression" ? object.properties : []) {
        if (!isProperty(each)) {
          unsure?.();
          continue;
        }
        const key = keyOf(each) ?? "";
        if (!keys.test(key)) {
          continue;
        }
        has = true;
        if (key !== "dates" && key !== "exclude" && key !== "holidays") {
          found.push(each.value);
          continue;
        }
        listOf(
          each.value,
          (value) => {
            // NOTE: A value that is no object of this file is read as it is.
            if (!isObjectOfFile(path, value) || !entriesOf(value, /^(start|end|from|to)$/)) {
              found.push(value);
            }
          },
          (leaf) => {
            // NOTE: A list typed as texts or `Date`s has no number to count.
            const none =
              /Literal$|Function/.test(leaf.type) ||
              nameOf(leaf) === "undefined" ||
              isPlainList(path, leaf);
            if (!none) {
              unsure?.(isMember(leaf));
            }
          }
        );
      }
      return has;
    };
    // NOTE: The options of a rule, what isn't written here can't be followed.
    const ruleOptions = (node: Loose): void => {
      if (node && !entriesOf(node, /^(start|until|dates|exclude)$/)) {
        if (!/^(Object|Identifier)/.test(node.type)) {
          unsure?.();
        } else if (node.type === "Identifier" && !written(path, node)) {
          unsure?.();
        }
      }
    };
    if (isFactory(path, nameOf(callee.object) ?? "")) {
      if (/^(utc|tz|parseZone)$/.test(name)) {
        found.push(args[0]);
      } else if (/^(preciseDiff|periods)$/.test(name)) {
        found.push(...args.slice(0, 2));
      } else if (/^(max|min|median)$/.test(name)) {
        // NOTE: The dates, or one list of them.
        if (args.length === 1 && args[0].type !== "SpreadElement") {
          listOf(
            args[0],
            (item) => found.push(item),
            (leaf) => found.push(leaf)
          );
        } else {
          found.push(...args);
        }
      } else if (name === "interval") {
        if (args.length > 1 || !entriesOf(args[0], /^(start|end)$/)) {
          found.push(...args.slice(0, 2));
        }
      } else if (name === "recurrence") {
        ruleOptions(args[0]);
      }
    }
    if ((name === "with" || name === "define") && isFactory(path, chainRoot(callee.object) ?? "")) {
      for (const arg of args) {
        for (const each of arg.type === "ArrayExpression" ? arg.elements : [arg]) {
          // NOTE: An addon is no config.
          if (
            bare(each)?.type !== "Identifier" ||
            bare(bindingOf(path, bare(each).name)?.parent?.node.init)?.type === "ObjectExpression"
          ) {
            entriesOf(bare(each), /^holidays$/);
          }
        }
      }
    }
    const kind = isDate(path, callee.object) ? "date" : kindOf(path, callee.object);
    if (kind === "recurrence" && name === "with") {
      ruleOptions(args[0]);
    }
    const counts = dateArguments[kind ?? ""];
    if (counts && Object.hasOwn(counts, name)) {
      found.push(...args.slice(0, counts[name]));
    }
    return found.filter(Boolean).map(bare);
  };

  // NOTE: The objects and arrays given as dates, and where: listed unless they are rewritten.
  const held: { path: ASTPath<Node>; value: Loose }[] = [];
  type Shown = boolean | "member";
  /**
   * `true` where `node` is shown to be fine as a date, or is an object or array to be rewritten.
   * `"member"` where it is a property of an unknown type, `false` for the rest.
   */
  const proven = (path: Loose, node: Loose, seen = new Set<object>()): Shown => {
    const value = bare(node);
    const { type } = value;
    if (isLiteralDate(value)) {
      held.push({ path, value });
      return true;
    }
    if (/Literal$|^(Unary|Binary)Expression$/.test(type)) {
      return true;
    }
    if (type === "ConditionalExpression" || type === "LogicalExpression") {
      // NOTE: `a && b` gives `a` only where it is no date. Each is judged, so that each is held.
      const branches =
        type === "ConditionalExpression"
          ? [value.consequent, value.alternate]
          : value.operator === "&&"
            ? [value.right]
            : [value.left, value.right];
      const shown = new Set(branches.map((each: Loose) => proven(path, each, seen)));
      return shown.has(false) ? false : shown.has("member") ? "member" : true;
    }
    if (nameOf(value) === "undefined" || isDate(path, value) || kindOf(path, value)) {
      return true;
    }
    if (type === "NewExpression") {
      return /^(Date$|Temporal\.)/.test(j(value.callee).toSource());
    }
    if (isCall(value)) {
      return /^(String|Number|parseInt|parseFloat|Date\.(now|parse|UTC)|Temporal\..*)$|\.(toISOString|toString|toJSON|format|valueOf|getTime|unix|toDate|join|trim)$/.test(
        j(value.callee).toSource()
      );
    }
    if (isMember(value)) {
      const typed = typeOf(path, value);
      return typed && isPlain(typed) ? true : "member";
    }
    if (type !== "Identifier") {
      return false;
    }
    const binding: Loose = bindingOf(path, value.name);
    const typed = binding ? bound(binding, new Set()) : undefined;
    if (typed && isPlain(typed)) {
      return true;
    }
    for (const statement of paths(j.ImportDeclaration) as Loose[]) {
      for (const item of statement.node.specifiers ?? []) {
        if (
          item.local?.name === value.name &&
          (!binding || /Import/.test(binding.parent.node.type))
        ) {
          const source = String(statement.node.source.value);
          const found = passes.value(file.path, source, item.imported?.name ?? "default");
          const given = declaredType(found?.id);
          const init = bare(found?.init);
          return given
            ? isPlain(given)
            : found?.mutableExport === false &&
                (/^(String|Numeric|Template|BigInt)Literal$|^Literal$/.test(init?.type ?? "") ||
                  (init?.type === "NewExpression" && nameOf(init.callee) === "Date"));
        }
      }
    }
    const declarator = binding?.parent?.node;
    // NOTE: A destructured property.
    const unknown: Shown = isProperty(declarator) ? "member" : false;
    if (
      declarator?.type !== "VariableDeclarator" ||
      declarator.id !== binding.node ||
      !declarator.init ||
      binding.parent.parent.node.kind !== "const" ||
      seen.has(declarator)
    ) {
      return unknown;
    }
    seen.add(declarator);
    const init = bare(declarator.init);
    // NOTE: An annotated const is the literal in it still.
    if (isLiteralDate(init)) {
      held.push({ path, value: init });
      return true;
    }
    return binding.node.typeAnnotation ? false : proven(binding.parent, init, seen);
  };

  // --- Is this 0.5 code? -----------------------------------------------------------------------

  // NOTE: 0.5's `defineAddon` takes the function, 0.6's the object, which may be in a const.
  function isInstall(path: Loose, given: Loose, maybe: boolean): boolean {
    const node = bare(given);
    if (node?.type !== "Identifier") {
      return node !== undefined && node.type !== "ObjectExpression";
    }
    const binding: Loose = bindingOf(path, node.name);
    const owner = binding?.parent?.node;
    const init = bare(owner?.init) ?? (owner?.id === binding?.node ? owner : undefined);
    return init?.type === "ObjectExpression" ? false : maybe || /Function/.test(init?.type ?? "");
  }

  // NOTE: A month or weekday number means something else in 0.6, and a number doesn't say which it
  // is. They are rewritten only in a file with syntax that only 0.5 has and none that only 0.6 has,
  // so a file written for 0.6 keeps its numbers. A value both versions take, such as month 0 or the
  // unit "D", shows nothing.
  let old = removed || defines.some((path) => isInstall(path, path.node.arguments[0], false));
  let current = datePack;
  let numbers = false;
  // NOTE: The dates, and the other objects whose numbers or `date` key count differently.
  const inputs = (path: Loose): Loose[] => {
    const { callee } = path.node;
    const args: Loose[] = path.node.arguments;
    const name = isMember(callee) ? (nameOf(callee.property) ?? "") : "";
    const changes =
      isMember(callee) &&
      ((name === "set" && args.length === 1 && isDate(path, callee.object)) ||
        (/^(add|subtract)$/.test(name) &&
          (isDate(path, callee.object) || kindOf(path, callee.object) === "duration")) ||
        (name === "duration" && isFactory(path, nameOf(callee.object) ?? "")));
    return [...(changes ? [args[0]] : []), ...datesOf(path)];
  };
  const oldGetters =
    /^(year|month|date|day|hour|minute|second|millisecond|quarter|daysInMonth|dayOfYear|week|isoWeek|weekYear|isoWeekYear|weekday|isoWeekday|isoWeeksInYear|businessDaysIntoMonth|monthCode|microsecond|nanosecond)$/;
  const newFields =
    /^(year|month|day|dayOfWeek|localeDayOfWeek|localeName|timeZoneId|calendarId|localeWeek|weekOfYear|localeWeekYear|yearOfWeek|weeksInYear|offset|hour|minute|second|millisecond|daysInMonth|quarter|dayOfYear)$/;
  const plurals = /^(years|months|weeks|days|hours|minutes|seconds|milliseconds)$/;
  for (const path of paths(j.Node) as Loose[]) {
    const { node } = path;
    if (node.comments?.some((each: Loose) => each.value.includes("TODO(yuga)"))) {
      current = true;
    }
    if (isMember(node) && !node.computed) {
      const name = nameOf(node.property) ?? "";
      const called = isCall(path.parent.node) && path.parent.node.callee === node;
      if (called) {
        current ||=
          name === "or" && (isDate(path, node.object) || kindOf(path, node.object) !== undefined);
      } else if (
        (newFields.test(name) && isDate(path, node.object)) ||
        (name === "reason" && (isDate(path, node.object) || kindOf(path, node.object)))
      ) {
        current = true;
      } else if (/^(y|M|D|h|m|s|ms|d|q|w)$/.test(name) && isDate(path, node.object)) {
        old = true;
      }
      continue;
    }
    if (node.type.endsWith("Literal")) {
      current ||= textOf(node) === "dayOfWeek";
    }
    if (!isCall(node)) {
      continue;
    }
    const { callee } = node;
    const args: Loose[] = node.arguments;
    for (const input of inputs(path)) {
      if (input?.type === "ArrayExpression") {
        numbers = true;
      } else if (input?.type === "ObjectExpression") {
        numbers = true;
        old ||= input.properties.some((each: Loose) => /^dates?$/.test(keyOf(each) ?? ""));
      }
    }
    if (!isMember(callee) || callee.computed) {
      continue;
    }
    const name = nameOf(callee.property) ?? "";
    const { object } = callee;
    const unit = Object.hasOwn(unitAt, name) ? textOf(args[unitAt[name]!]) : undefined;
    const removedUnit = dateUnit.test(unit ?? "");
    if (isDate(path, object)) {
      old ||=
        oldGetters.test(name) ||
        (args.length === 0 && /^(tz|chronology|locale|utcOffset)$/.test(name)) ||
        removedUnit;
      numbers ||= (name === "get" || name === "set") && args.length > 0;
    } else {
      const kind = kindOf(path, object);
      old ||=
        (kind !== undefined && removedUnit) ||
        (args.length === 0 &&
          ((kind === "duration" && (plurals.test(name) || name === "locale")) ||
            (kind === "recurrence" && (name === "count" || name === "locale")) ||
            (kind === "interval" && /^(length|duration|tz|locale)$/.test(name))));
    }
  }
  const keep = leave || !old || current;

  // --- Fields ----------------------------------------------------------------------------------

  const statementOf = (path: ASTPath<Node>): Loose => {
    let up: Loose = path;
    while (up.parent && !bodies.test(up.parent.node.type)) {
      up = up.parent;
    }
    return up.node;
  };
  const todo = (path: ASTPath<Node>, message: string): void => {
    const statement = statementOf(path);
    const text = ` TODO(yuga): ${message} ${upgradeGuide}`;
    const comments: Loose[] = (statement.comments ??= []);
    if (!comments.some((each) => each.value === text)) {
      comments.push(j.commentLine(text, true, false));
      result.todos.push({
        line: (path.node as Loose).loc?.start.line ?? statement.loc?.start.line ?? 0,
        message,
      });
      change();
    }
  };
  const leftNumbers = (path: ASTPath<Node>, value?: Loose): void => {
    list(path, "numbers", value);
    // NOTE: The comment keeps a second run from counting them.
    if (leave) {
      todo(
        path,
        "the month and weekday numbers of this file weren't counted anew: count its months from 1, Sunday is 7."
      );
    }
  };
  const { isDuration, converted } = rewriteFields({
    j,
    root,
    isDate,
    isMixed,
    isFactory,
    bindingOf,
    objectInput: addons.has("inputs"),
    ofYugajs: new Set(),
    bare: false,
    change,
    upgrade: {
      keep: keep ? (path) => leftNumbers(path) : undefined,
      inputs: (path) => {
        const dates = datesOf(path, (member) => list(path, member ? "member" : "input-unknown"));
        for (const value of dates) {
          const shown = proven(path, value);
          if (shown !== true) {
            list(path, shown === "member" ? "member" : "input-unknown");
          }
        }
        return dates;
      },
    },
    flag: (path, code, message) => {
      // NOTE: A field read without a call is 0.6's own.
      if (code === "field-unknown" || code === "field-reference") {
        return;
      }
      // NOTE: What was left as it was throws or doesn't type-check: it needs no comment, unless the
      // months around it were counted anew, so that a second run doesn't count them again.
      const loud =
        code === "weeks-plural" ||
        code === "field-optional" ||
        (code === "field-set" && !message.includes("clamps"));
      if (loud && (keep || !numbers)) {
        return;
      }
      // NOTE: What isn't rewritten is listed by `proven`, with no comment at each.
      if (code === "field-input") {
        return;
      }
      todo(
        path,
        message
          .replaceAll("Day.js's", "0.5's")
          .replaceAll("Day.js", "0.5")
          .replaceAll("yugajs's", "0.6's")
          .replaceAll("yugajs", "0.6")
      );
    },
  });

  for (const { path, value } of held) {
    if (!keep) {
      list(path, "input-unknown", value);
    } else if (!converted.has(value)) {
      leftNumbers(path, value);
    }
  }
  // NOTE: Whether the object at `path` is an amount, or Temporal's, whose months count from 1: where
  // it is written, or wherever its const is named.
  const isNoDate = (path: Loose): boolean => {
    const wrapper = /^(TS\w+Expression|ConditionalExpression|LogicalExpression)$/;
    const takes = (at: Loose): boolean => {
      let up: Loose = at;
      while (wrapper.test(up.parent.node.type)) {
        up = up.parent;
      }
      const call = up.parent.node;
      // NOTE: `dates.add(value)` of a Set keeps the value as it is.
      const set: Loose = bindingOf(at, nameOf(call.callee?.object) ?? "");
      const isSet =
        /\bSet\b/.test(nameOf(set?.parent?.node.init?.callee) ?? "") ||
        nameOf(set?.node.typeAnnotation?.typeAnnotation.typeName) === "Set";
      return (
        !isSet &&
        isCall(call) &&
        call.arguments.includes(up.node) &&
        (/^(add|subtract|duration)$/.test(nameOf(call.callee.property) ?? "") ||
          j(call.callee).toSource().startsWith("Temporal."))
      );
    };
    if (takes(path)) {
      return true;
    }
    let up: Loose = path;
    while (wrapper.test(up.parent.node.type)) {
      up = up.parent;
    }
    const declarator = up.parent.node;
    if (declarator.type !== "VariableDeclarator" || declarator.id.type !== "Identifier") {
      return false;
    }
    const { name } = declarator.id;
    const mentions: Loose[] = root
      .find(j.Identifier, { name })
      .paths()
      .filter(
        (each: Loose) =>
          each.node !== declarator.id &&
          bindingOf(each, name)?.node === declarator.id &&
          !(isMember(each.parent.node) && each.parent.node.property === each.node) &&
          !(isProperty(each.parent.node) && each.parent.node.value !== each.node)
      );
    return mentions.length > 0 && mentions.every(takes);
  };

  // NOTE: A safety net: what looks like a date of 0.5, wherever it is used.
  if (old) {
    for (const path of paths(j.Node) as Loose[]) {
      const { node } = path;
      let shaped = false;
      if (node.type === "ObjectExpression") {
        const keys: string[] = node.properties.map((each: Loose) => keyOf(each) ?? "");
        const has = (name: RegExp): boolean => keys.some((key) => name.test(key));
        // NOTE: A record has a `date` too: with a year or a month it is a date.
        shaped =
          (has(/^month$/) && has(/^(year|day|date|hour|minute)$/)) ||
          (has(/^date$/) && has(/^(year|month)$/));
      } else if (node.type === "ArrayExpression") {
        const [year, month] = node.elements;
        const number = numberOf(year);
        shaped = number !== undefined && number >= 1000 && number <= 9999 && !!month;
        shaped &&= numberOf(month) !== undefined ? numberOf(month)! <= 12 : numberOf(month) !== 0;
      }
      const { start, end } = node.loc ?? {};
      if (
        shaped &&
        !converted.has(node) &&
        !isNoDate(path) &&
        start &&
        !noted.some(
          ({ line, value }) => !converted.has(value) && line >= start.line && line <= end.line
        )
      ) {
        list(path, "literal");
      }
    }
  }

  // NOTE: A month or weekday read or set by a parameter of unknown type.
  for (const path of paths(j.CallExpression) as Loose[]) {
    const { callee, arguments: args } = path.node;
    const name = isMember(callee) ? nameOf(callee.property) : undefined;
    if (args.length !== (name === "get" ? 1 : name === "set" ? 2 : -1)) {
      continue;
    }
    const receiver: Loose = bindingOf(path, nameOf(callee.object) ?? "");
    const unit: Loose = bindingOf(path, nameOf(args[0]) ?? "");
    const type = unit?.node.typeAnnotation;
    const counted = /^(months?|M|days?|d)$/.test(textOf(args[0]) ?? "");
    if (
      receiver?.parent &&
      /Function/.test(receiver.parent.node.type) &&
      !receiver.node.typeAnnotation &&
      (counted || (type && /["'](month|day)["']/.test(j(type).toSource())))
    ) {
      list(path, "unit-unknown");
    }
  }

  // NOTE: The unit "date" of a value of unknown kind, what is a date has "day" by now.
  for (const path of paths(j.CallExpression) as Loose[]) {
    const { callee, arguments: args } = path.node;
    const name = isMember(callee) ? (nameOf(callee.property) ?? "") : "";
    // NOTE: `get("date")` is a field's, and `as()` and `length()` are no date's.
    const at =
      Object.hasOwn(unitAt, name) && !/^(get|set|as|length)$/.test(name) ? unitAt[name]! : -1;
    if (
      /^dates?$/i.test(textOf(args[at]) ?? "") &&
      !isDate(path, callee.object) &&
      kindOf(path, callee.object) === undefined &&
      !isFactory(path, nameOf(callee.object) ?? "")
    ) {
      list(path, "date-unit");
    }
  }

  // --- What only 0.5 of yugajs had -------------------------------------------------------------

  const property = (path: Loose, name: string): void => {
    const { callee } = path.node;
    callee.property = j.identifier(name);
    callee.comments = path.node.comments;
    path.replace(callee);
    change();
  };
  const renamed: Record<string, string> = {
    tz: "timeZoneId",
    chronology: "calendarId",
    monthCode: "monthCode",
    microsecond: "microsecond",
    nanosecond: "nanosecond",
  };
  const isDateOnly = (node: Loose): boolean =>
    node.type === "ArrayExpression"
      ? node.elements.some((each: Loose) => each && isDateOnly(each))
      : dateOnly.test(textOf(node) ?? "x") || node.type === "Identifier";
  const hasText = (path: Loose, node: Loose): boolean => {
    if (node.type === "ObjectExpression") {
      return node.properties.some((each: Loose) => isProperty(each) && hasText(path, each.value));
    }
    if (node.type === "ArrayExpression") {
      return node.elements.some((each: Loose) => each && hasText(path, each));
    }
    return isDate(path, node) || kindOf(path, node) === "interval";
  };

  // NOTE: 0.5 read the `date` and `dates` of a duration's object as days.
  const renameKeys = (path: Loose, object: Loose): void => {
    if (
      object?.type === "Identifier" &&
      bindingOf(path, object.name)?.parent?.node.init?.properties?.some((each: Loose) =>
        dateUnit.test(keyOf(each) ?? "")
      )
    ) {
      list(path, "date-key");
    }
    for (const each of object?.type === "ObjectExpression" ? object.properties : []) {
      const key = keyOf(each);
      if (key !== undefined && dateUnit.test(key)) {
        each.key = j.identifier(key.endsWith("s") ? "days" : "day");
        each.shorthand = false;
        change();
      }
    }
  };

  // NOTE: Whether the only argument of toLocaleString() is a locale or options.
  const localeArgument = (path: Loose, node: Loose): "locale" | "options" | "unknown" => {
    let value = node;
    if (value.type === "Identifier") {
      const binding: Loose = bindingOf(path, value.name);
      const type = binding?.node.typeAnnotation?.typeAnnotation;
      if (type?.type === "TSStringKeyword" || type?.type === "TSArrayType") {
        return "locale";
      }
      const declarator = binding?.parent?.node;
      value = declarator?.type === "VariableDeclarator" ? declarator.init : undefined;
    }
    while (/^TS(As|Satisfies)Expression$/.test(value?.type ?? "")) {
      value = value.expression;
    }
    if (value?.type === "ObjectExpression") {
      return "options";
    }
    return value && (textOf(value) !== undefined || value.type === "ArrayExpression")
      ? "locale"
      : "unknown";
  };

  for (const path of (paths(j.CallExpression) as Loose[]).toReversed()) {
    const { callee } = path.node;
    const args: Loose[] = path.node.arguments;
    const [first] = args;
    if (nameOf(callee) === "String" && first && hasText(path, first)) {
      list(path, "text");
    }
    const factory = nameOf(callee);
    if (factory !== undefined && isFactory(path, factory)) {
      const init = bindingOf(path, factory)?.parent?.node.init;
      if (init && isMember(init.callee) && nameOf(init.callee.property) === "locale" && first) {
        if (isDate(path, first)) {
          list(path, "factory-locale");
        }
      }
      if (args[1]?.type === "ArrayExpression") {
        list(path, "format-list");
      }
    }
    if (
      (factory !== undefined && isFactory(path, factory)) ||
      (isMember(callee) && isFactory(path, nameOf(callee.object) ?? ""))
    ) {
      if (noSuchDate(textOf(first))) {
        list(path, "no-such-date");
      }
    }
    if (!isMember(callee) || callee.computed) {
      continue;
    }
    const name = nameOf(callee.property) ?? "";
    const { object } = callee;
    if (nameOf(object) === "JSON" && name === "stringify" && first && hasText(path, first)) {
      list(path, "text");
    }
    if (isFactory(path, nameOf(object) ?? "")) {
      if (name === "duration") {
        renameKeys(path, first);
      }
      if (name === "parseFormat") {
        list(path, "parse-format");
      } else if (name === "interval" && first && textOf(first) !== undefined) {
        list(path, "interval-text");
      }
      continue;
    }
    const renameUnit = (): void => {
      if (/^(add|subtract|diff|length|as|contains)$/.test(name)) {
        const at = unitAt[name]!;
        if (dateUnit.test(textOf(args[at]) ?? "")) {
          args[at] = j.stringLiteral("day");
          change();
        }
      }
    };
    if (isDate(path, object)) {
      renameUnit();
      if (name === "add" || name === "subtract") {
        renameKeys(path, first);
      }
      if (args.length === 0 && Object.hasOwn(renamed, name)) {
        property(path, renamed[name]!);
        continue;
      }
      if (
        (name === "add" || name === "subtract") &&
        first?.type === "ObjectExpression" &&
        first.properties.length > 1 &&
        addons.has("inputs")
      ) {
        list(path, "object-add");
      }
      if (name === "toString" || name === "toJSON") {
        list(path, "text");
      } else if (name === "endOf" && !/^(ms|milliseconds?)$/.test(textOf(first) ?? "")) {
        list(path, "end-of");
      } else if (
        name === "format" &&
        textOf(first)
          ?.replaceAll(/\[[^\]]*\]/g, "")
          .includes("SSSS")
      ) {
        list(path, "fraction-format");
      } else if (
        (name === "add" || name === "subtract") &&
        !Number.isInteger(numberOf(first) ?? 0)
      ) {
        list(path, "fraction");
      }
      continue;
    }
    if (isDuration(path, object) || kindOf(path, object) === "duration") {
      renameUnit();
      if (name === "add" || name === "subtract") {
        renameKeys(path, first);
      }
      if (name === "toLocaleString") {
        if (args.length === 0 && !addons.has("durationFormat")) {
          list(path, "duration-text");
        } else if (args.length === 1) {
          const kind = localeArgument(path, first);
          if (kind === "options") {
            args.unshift(j.identifier("undefined"));
            change();
          } else if (kind === "unknown") {
            list(path, "duration-options");
          }
        }
      }
      continue;
    }
    const kind = kindOf(path, object);
    if (kind === "interval") {
      renameUnit();
      if (name === "toString" || name === "toJSON") {
        list(path, "text");
      } else if (args.length === 0 && (name === "length" || name === "duration")) {
        property(path, name);
      } else if (args.length === 0 && (name === "tz" || name === "locale")) {
        property(path, name === "tz" ? "timeZoneId" : "localeName");
      } else if (name === "length" && args.length === 1) {
        if (!isStable(object)) {
          todo(path, "length(unit) is end.diff(start, unit) in 0.6: rewrite this call.");
          continue;
        }
        const end = j.memberExpression(object, j.identifier("end"));
        const start = j.memberExpression(object, j.identifier("start"));
        const next = j.callExpression(j.memberExpression(end, j.identifier("diff")), [
          start,
          args[0],
        ]);
        next.comments = path.node.comments;
        path.replace(next);
        result.needs.add("diff");
        change();
      }
    } else if (kind === "recurrence" && args.length === 0) {
      if (name === "count") {
        property(path, name);
      } else if (name === "locale") {
        property(path, "localeName");
      }
    }
  }

  for (const path of paths(j.TemplateLiteral) as Loose[]) {
    if (
      path.parent.node.type !== "TaggedTemplateExpression" &&
      path.node.expressions.some((each: Loose) => hasText(path, each))
    ) {
      list(path, "text");
    }
  }

  // NOTE: `d.M` and its siblings are gone, they would read `undefined`.
  const short: Record<string, string> = {
    y: "year",
    M: "month",
    D: "day",
    h: "hour",
    m: "minute",
    s: "second",
    ms: "millisecond",
    d: "dayOfWeek",
    q: "quarter",
    // NOTE: The ISO week, of the weeks addon.
    w: "weekOfYear",
  };
  for (const path of paths(j.MemberExpression) as Loose[]) {
    const { node, parent } = path;
    const name = node.computed ? "" : (nameOf(node.property) ?? "");
    if (
      !Object.hasOwn(short, name) ||
      (isCall(parent.node) && parent.node.callee === node) ||
      (parent.node.type === "AssignmentExpression" && parent.node.left === node) ||
      !isDate(path, node.object)
    ) {
      continue;
    }
    node.property = j.identifier(short[name]!);
    change();
    if (name === "M" || name === "d") {
      // NOTE: `d.M!` would be `d.month - 1!`, and what is read is never missing.
      let at: Loose = path;
      while (at.parent.node.type === "TSNonNullExpression") {
        at = at.parent;
      }
      at.replace(
        j.binaryExpression(name === "M" ? "-" : "%", node, j.numericLiteral(name === "M" ? 1 : 7))
      );
    }
  }

  // Whether the object at `path` is the config of a yugajs addon: `[businessDays, { ... }]`, an
  // argument of `with()` of a factory, or typed as one.
  const isConfig = (path: Loose): boolean => {
    let value: Loose = path;
    while (/^TS(As|Satisfies)Expression$/.test(value.parent.node.type)) {
      if (/BusinessDaysConfig/.test(j(value.parent.node.typeAnnotation).toSource())) {
        return true;
      }
      value = value.parent;
    }
    const parent: Loose = value.parent.node;
    if (parent.type === "ArrayExpression") {
      return fromYugajs.has(nameOf(parent.elements[0]) ?? "");
    }
    if (isCall(parent)) {
      return (
        isMember(parent.callee) &&
        nameOf(parent.callee.property) === "with" &&
        isFactory(value, chainRoot(parent.callee.object) ?? "")
      );
    }
    if (parent.type !== "VariableDeclarator") {
      return false;
    }
    const { id } = parent;
    if (/BusinessDaysConfig/.test(id.typeAnnotation ? j(id.typeAnnotation).toSource() : "")) {
      return true;
    }
    return root
      .find(j.Identifier, { name: id.name })
      .paths()
      .some(
        (other: Loose) =>
          other.node !== id && other.parent.node.type === "ArrayExpression" && isConfig(other)
      );
  };

  // --- Options ---------------------------------------------------------------------------------

  for (const path of paths(j.Node) as Loose[]) {
    const { node } = path;
    if (!isProperty(node) || node.computed) {
      continue;
    }
    const key = keyOf(node);
    // NOTE: Sunday is 7, there is no weekday 0 in 0.6, so a 0 can only be 0.5's.
    const sundays = key === "workingDays" && node.value.type === "ArrayExpression";
    if (sundays && !isConfig(path.parent)) {
      if (node.value.elements.some((each: Loose) => numberOf(each) === 0)) {
        list(path, "sunday");
      }
    } else if (sundays) {
      node.value.elements.forEach((each: Loose, index: number) => {
        if (numberOf(each) === 0) {
          node.value.elements[index] = j.numericLiteral(7);
          change();
        }
      });
      continue;
    }
    if (
      (key === "months" || key === "monthsShort") &&
      !(path.parent.node.properties as Loose[]).some((each) => keyOf(each) === `$${key}`) &&
      /["']yugajs/.test(file.source) &&
      /\b(define|updateLocale|locales)\b/.test(file.source)
    ) {
      list(path, "month-names");
    }
    // NOTE: An option of `periods()` and of a rule, by the call around it.
    let call: Loose = path.parent;
    while (call && !isCall(call.node)) {
      call = call.parent;
    }
    const callee = call?.node.callee;
    const method = isMember(callee) ? nameOf(callee.property) : undefined;
    if (method === "periods" && key === "week" && numberOf(node.value) === 0) {
      node.value = j.numericLiteral(7);
      change();
    } else if (method === "recurrence" || method === "with") {
      if (key === "allDay" && node.value.value !== false) {
        list(path, "all-day");
      } else if ((key === "exclude" || key === "until") && isDateOnly(node.value)) {
        list(path, "days");
      }
    }
  }

  // --- defineAddon -----------------------------------------------------------------------------

  const addonNames = new Set<string>();
  for (const [local] of fromYugajs) {
    addonNames.add(local);
  }
  for (const path of defines) {
    const call = path.node;
    const [fn, requires] = call.arguments;
    const declarator = path.parent.node;
    const variable = declarator.type === "VariableDeclarator" ? nameOf(declarator.id) : undefined;
    if (variable) {
      addonNames.add(variable);
    }
    if (!isInstall(path, fn, true)) {
      continue;
    }
    const types = (call.typeParameters ?? call.typeArguments)?.params[1];
    // NOTE: The union names the required addons too.
    const required = new Set((requires?.elements ?? []).map(nameOf));
    const own: string[] = (types?.type === "TSUnionType" ? types.types : [types])
      .map((each: Loose) => each?.literal?.value)
      .filter((each: Loose) => typeof each === "string" && !required.has(each));
    const id: string | undefined = own.length === 1 ? own[0] : variable;
    const keys = ["config", "Class", "yuga"];
    const inline =
      /^(ArrowFunctionExpression|FunctionExpression)$/.test(fn.type) &&
      !fn.async &&
      !fn.generator &&
      fn.params.length <= keys.length &&
      fn.params.every((each: Loose) => each.type === "Identifier") &&
      (fn.type !== "FunctionExpression" ||
        (fn.id === null && j(fn).find(j.Identifier, { name: "arguments" }).size() === 0));
    const isUsed = (name: string): boolean => j(fn.body).find(j.Identifier, { name }).size() > 0;
    // NOTE: The annotations of the parameters are kept, which needs one for each that is taken.
    const typed = inline
      ? fn.params.filter((param: Loose) => isUsed(param.name) && param.typeAnnotation)
      : [];
    const untyped = inline
      ? fn.params.filter((param: Loose) => isUsed(param.name) && !param.typeAnnotation)
      : [];
    if (!inline || id === undefined || (typed.length > 0 && untyped.length > 0)) {
      list(path, "addon");
      continue;
    }
    const taken = fn.params.flatMap((param: Loose, index: number) => {
      if (!isUsed(param.name)) {
        return [];
      }
      const entry = j.objectProperty(j.identifier(keys[index]!), j.identifier(param.name));
      (entry as Loose).shorthand = param.name === keys[index];
      return [entry];
    });
    const body =
      fn.body.type === "BlockStatement"
        ? fn.body
        : j.blockStatement([j.expressionStatement(fn.body)]);
    const pattern: Loose = j.objectPattern(taken);
    if (typed.length > 0) {
      pattern.typeAnnotation = j.tsTypeAnnotation(
        j.tsTypeLiteral(
          fn.params.flatMap((param: Loose, index: number) =>
            isUsed(param.name)
              ? [
                  j.tsPropertySignature(
                    j.identifier(keys[index]!),
                    param.typeAnnotation,
                    Boolean(param.optional)
                  ),
                ]
              : []
          )
        )
      );
    }
    const install = j.objectMethod(
      "method",
      j.identifier("install"),
      taken.length > 0 ? [pattern] : [],
      body
    );
    const entries: Loose[] = [j.objectProperty(j.identifier("id"), j.stringLiteral(id))];
    if (requires) {
      entries.push(j.objectProperty(j.identifier("requires"), requires));
    }
    entries.push(install);
    call.arguments = [j.objectExpression(entries)];
    change();
  }
  // NOTE: `addon.dependencies` is `addon.requires`.
  for (const { node } of paths(j.MemberExpression) as Loose[]) {
    if (
      !node.computed &&
      nameOf(node.property) === "dependencies" &&
      addonNames.has(nameOf(node.object) ?? "")
    ) {
      node.property = j.identifier("requires");
      change();
    }
  }

  // NOTE: A literal is rewritten or listed, never both, and each place once.
  for (const { reason, line, value } of noted) {
    if (
      (value === undefined || !converted.has(value)) &&
      !result.listed.some((each) => each.reason === reason && each.line === line)
    ) {
      result.listed.push({ reason, line });
    }
  }

  if (changed) {
    const output = root.toSource({ quote: "double" });
    if (output !== file.source) {
      result.output = output;
      // NOTE: What the rewrites added that only an addon has.
      for (const [addon, call] of [
        ["setters", /\.set\(/g],
        ["diff", /\.diff\(/g],
      ] as const) {
        if (count(output, call) > count(file.source, call)) {
          result.needs.add(addon);
        }
      }
    }
  }
  return result;
};
