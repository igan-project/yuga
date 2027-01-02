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
const dateUnit = /^(D|[Dd][Aa][Tt][Ee][Ss]?)$/;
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

  return (file: string, specifier: string, name: string, type = false): boolean => {
    if (librarySource.test(specifier)) {
      return specifier === "yugajs" && name === (type ? "Yuga" : "yuga");
    }
    const target = resolveImport(file, specifier);
    return target !== undefined && find(target, name, type, new Set());
  };
};

const count = (text: string, call: RegExp): number => text.match(call)?.length ?? 0;

const bodies = /^(Program|BlockStatement|TSModuleBlock|StaticBlock|SwitchCase)$/;

/**
 * Upgrades one file from yugajs 0.5 to 0.6.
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
  const result: Upgraded = { output: undefined, listed: [], todos: [], needs: new Set() };
  // NOTE: Cheap exit: what imports nothing has no factory.
  if (!file.source.includes("import")) {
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
  const list = (path: ASTPath<Node>, reason: Reason): void => {
    const line = (path.node as Loose).loc?.start.line ?? 0;
    if (!result.listed.some((each) => each.reason === reason && each.line === line)) {
      result.listed.push({ reason, line });
    }
  };

  // --- What is yugajs's ------------------------------------------------------------------------

  const programScope = (paths(j.Program)[0] as Loose).scope;
  const bindings = new Map<string, Set<Loose>>();
  const bind = (name: string, scope: Loose): void => {
    bindings.set(name, (bindings.get(name) ?? new Set()).add(scope));
  };
  // NOTE: The names imported from yugajs, by what they are imported as.
  const fromYugajs = new Map<string, string>();
  let uses = false;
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

  // --- Is this 0.5 code? -----------------------------------------------------------------------

  // NOTE: A month or weekday number means something else in 0.6, and a number doesn't say which it
  // is. They are rewritten only in a file with code that only 0.5 has and none that only 0.6 has,
  // so a second run and a file written for 0.6 keep their numbers.
  let old = false;
  let current = false;
  let numbers = false;
  const inputs = (path: Loose): Loose[] => {
    const { callee } = path.node;
    const args: Loose[] = path.node.arguments;
    const factory =
      (callee.type === "Identifier" && isFactory(path, callee.name)) ||
      (isMember(callee) &&
        /^(utc|tz)$/.test(nameOf(callee.property) ?? "") &&
        isFactory(path, nameOf(callee.object) ?? ""));
    const set =
      isMember(callee) &&
      nameOf(callee.property) === "set" &&
      args.length === 1 &&
      isDate(path, callee.object);
    return factory || set ? [args[0]] : [];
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
        current ||= name === "or";
      } else if (name === "reason" || (newFields.test(name) && isDate(path, node.object))) {
        current = true;
      } else if (/^(y|M|D|h|m|s|ms|d|q)$/.test(name) && isDate(path, node.object)) {
        old = true;
      }
      continue;
    }
    if (node.type.endsWith("Literal")) {
      current ||=
        textOf(node) === "dayOfWeek" || String(node.value).startsWith("yugajs/locale/date/");
    }
    if (!isCall(node)) {
      continue;
    }
    const { callee } = node;
    const args: Loose[] = node.arguments;
    for (const input of inputs(path)) {
      if (input?.type === "ArrayExpression") {
        numbers = true;
        old ||= numberOf(input.elements[1]) === 0;
      } else if (input?.type === "ObjectExpression") {
        numbers = true;
        old ||= input.properties.some(
          (each: Loose) =>
            /^(date|dates)$/.test(keyOf(each) ?? "") ||
            (/^(month|months|M)$/.test(keyOf(each) ?? "") && numberOf(each.value) === 0)
        );
      }
    }
    if (!isMember(callee) || callee.computed) {
      continue;
    }
    const name = nameOf(callee.property) ?? "";
    const { object } = callee;
    if (isDate(path, object)) {
      old ||=
        oldGetters.test(name) ||
        (args.length === 0 && /^(tz|chronology|locale|utcOffset)$/.test(name)) ||
        args.some((each: Loose) => dateUnit.test(textOf(each) ?? ""));
      numbers ||= (name === "get" || name === "set") && args.length > 0;
    } else {
      const kind = kindOf(path, object);
      old ||=
        args.length === 0 &&
        ((kind === "duration" && (plurals.test(name) || name === "locale")) ||
          (kind === "recurrence" && (name === "count" || name === "locale")) ||
          (kind === "interval" && /^(length|duration|tz|locale)$/.test(name)));
    }
  }
  const keep = !old || current;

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
  const { isDuration } = rewriteFields({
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
    upgrade: { keep: keep ? (path) => list(path, "numbers") : undefined },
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
      if (name === "parseFormat") {
        list(path, "parse-format");
      } else if (name === "interval" && first && textOf(first) !== undefined) {
        list(path, "interval-text");
      }
      continue;
    }
    if (isDate(path, object)) {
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
      if (/^(add|subtract|diff)$/.test(name) && dateUnit.test(textOf(args[1]) ?? "")) {
        args[1] = j.stringLiteral("day");
        change();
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
      if (name === "toLocaleString") {
        if (args.length === 0 && !addons.has("durationFormat")) {
          list(path, "duration-text");
        } else if (args.length === 1 && first.type === "ObjectExpression") {
          args.unshift(j.identifier("undefined"));
          change();
        } else if (
          args.length === 1 &&
          first.type === "Identifier" &&
          values.only(path, first.name)?.node?.type === "ObjectExpression"
        ) {
          args.unshift(j.identifier("undefined"));
          change();
        }
      }
      continue;
    }
    const kind = kindOf(path, object);
    if (kind === "interval") {
      if (name === "toString" || name === "toJSON") {
        list(path, "text");
      } else if (args.length === 0 && (name === "length" || name === "duration")) {
        property(path, name);
      } else if (args.length === 0 && (name === "tz" || name === "locale")) {
        property(path, name === "tz" ? "timeZoneId" : "localeName");
      } else if (
        name === "length" &&
        args.length === 1 &&
        /^(Identifier|ThisExpression)$/.test(object.type)
      ) {
        const end = j.memberExpression(object, j.identifier("end"));
        const start = j.memberExpression(object, j.identifier("start"));
        const next = j.callExpression(j.memberExpression(end, j.identifier("diff")), [
          start,
          first,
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
    if (name === "M") {
      path.replace(j.binaryExpression("-", node, j.numericLiteral(1)));
    } else if (name === "d") {
      path.replace(j.binaryExpression("%", node, j.numericLiteral(7)));
    }
  }

  // --- Options ---------------------------------------------------------------------------------

  for (const path of paths(j.Node) as Loose[]) {
    const { node } = path;
    if (!isProperty(node) || node.computed) {
      continue;
    }
    const key = keyOf(node);
    // NOTE: Sunday is 7, there is no weekday 0 in 0.6, so a 0 can only be 0.5's.
    if (key === "workingDays" && node.value.type === "ArrayExpression") {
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

  // --- Imports and types -----------------------------------------------------------------------

  for (const path of paths(j.Node) as Loose[]) {
    const { node } = path;
    if (node.type.endsWith("Literal") && typeof node.value === "string") {
      if (/^yugajs\/locale\/range(\/|$)/.test(node.value)) {
        node.value = node.value.replace("/locale/range", "/locale/date");
        // NOTE: Printed anew, the parser keeps the old text.
        path.replace(j.stringLiteral(node.value));
        change();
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
      } else if (right === "Valid" && /^(Yuga|Duration|Interval|Recurrence)$/.test(last ?? "")) {
        path.replace(node.left);
        change();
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
    if (fn === undefined || fn.type === "ObjectExpression") {
      continue;
    }
    const types = (call.typeParameters ?? call.typeArguments)?.params[1];
    const named = (types?.type === "TSUnionType" ? types.types : [types]).find(
      (each: Loose) => typeof each?.literal?.value === "string"
    );
    const id: string | undefined = named?.literal.value ?? variable;
    const keys = ["config", "Class", "yuga"];
    const inline =
      /^(ArrowFunctionExpression|FunctionExpression)$/.test(fn.type) &&
      !fn.async &&
      !fn.generator &&
      fn.params.length <= keys.length &&
      fn.params.every((each: Loose) => each.type === "Identifier") &&
      (fn.type !== "FunctionExpression" ||
        (fn.id === null && j(fn).find(j.Identifier, { name: "arguments" }).size() === 0));
    if (!inline || id === undefined) {
      list(path, "addon");
      continue;
    }
    const isUsed = (name: string): boolean => j(fn.body).find(j.Identifier, { name }).size() > 0;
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
    const install = j.objectMethod(
      "method",
      j.identifier("install"),
      taken.length > 0 ? [j.objectPattern(taken)] : [],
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
