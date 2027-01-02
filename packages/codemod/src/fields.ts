import type { ASTPath, JSCodeshift, Node } from "jscodeshift";

// NOTE: yugajs reads a field as a property (`d.year`) and changes one with `set()`, Day.js has a
// method for both. A few fields also count differently: the month from 1, the weekday from Monday 1.

// NOTE: A structural view of the nodes, the builders check the real ones.
// oxlint-disable-next-line typescript/no-explicit-any
type Loose = any;

/**
 * A Day.js getter or setter: the yugajs property, how Day.js's value differs from it, and the
 * values `set()` takes with Day.js's result. Past them Day.js rolls over, `set()` clamps.
 */
interface Field {
  property: string;
  /**
   * Day.js's value in terms of the property.
   */
  read?: "minusOne" | "sundayZero";
  /**
   * The range of Day.js's argument that `set()` takes, `any` when yugajs clamps as Day.js does.
   */
  set?: readonly [number, number] | "any";
  /**
   * The unit of the `add` that rolls over as Day.js's setter does.
   */
  add?: "day" | "month";
}

const fields: Readonly<Record<string, Field>> = {
  year: { property: "year", set: "any" },
  month: { property: "month", read: "minusOne", set: [0, 11], add: "month" },
  date: { property: "day", set: [1, 28], add: "day" },
  day: { property: "dayOfWeek", read: "sundayZero", add: "day" },
  hour: { property: "hour", set: [0, 23] },
  minute: { property: "minute", set: [0, 59] },
  second: { property: "second", set: [0, 59] },
  millisecond: { property: "millisecond", set: [0, 999] },
  quarter: { property: "quarter", set: [1, 4], add: "month" },
  daysInMonth: { property: "daysInMonth" },
  dayOfYear: { property: "dayOfYear", set: [1, 365], add: "day" },
  week: { property: "localeWeek", add: "day" },
  isoWeek: { property: "weekOfYear", add: "day" },
  weekYear: { property: "localeWeekYear" },
  isoWeekYear: { property: "yearOfWeek" },
  isoWeekday: { property: "dayOfWeek", set: [1, 7], add: "day" },
  weekday: { property: "localeDayOfWeek", read: "minusOne", set: [0, 6], add: "day" },
  isoWeeksInYear: { property: "weeksInYear" },
  businessDaysIntoMonth: { property: "businessDaysIntoMonth" },
};

// The units of Day.js's `get` and `set`, by the method that reads them.
const units: Readonly<Record<string, string>> = {
  y: "year",
  year: "year",
  M: "month",
  month: "month",
  D: "date",
  date: "date",
  d: "day",
  day: "day",
  h: "hour",
  hour: "hour",
  m: "minute",
  minute: "minute",
  s: "second",
  second: "second",
  ms: "millisecond",
  millisecond: "millisecond",
  Q: "quarter",
  quarter: "quarter",
  week: "week",
  w: "week",
  weekday: "weekday",
};

const unitOf = (text: string): string | undefined =>
  units[text] ?? units[text.toLowerCase().replace(/s$/, "")];

const durationFields = new Set([
  "years",
  "months",
  "weeks",
  "days",
  "hours",
  "minutes",
  "seconds",
  "milliseconds",
]);

// The keys of Day.js's objects (`objectSupport`) and `add` objects that yugajs names differently.
const dateKeys = new Set(["date", "dates", "D"]);
const monthKeys = new Set(["month", "months", "M"]);
const weekdayKeys = new Set(["day", "days", "d"]);
const boundaries = new Set([
  "startOf",
  "endOf",
  "isSame",
  "isBefore",
  "isAfter",
  "isSameOrBefore",
  "isSameOrAfter",
  "isBetween",
]);

export interface FieldsContext {
  j: JSCodeshift;
  root: ReturnType<JSCodeshift>;
  isDate: (path: ASTPath<Node>, node: Loose) => boolean;
  /**
   * Whether `node` is a date in some cases only.
   */
  isMixed: (path: ASTPath<Node>, node: Loose) => boolean;
  isFactory: (path: ASTPath<Node>, name: string) => boolean;
  bindingOf: (path: ASTPath<Node>, name: string) => Loose;
  flag: (path: ASTPath<Node>, code: string, message: string) => void;
  /**
   * Day.js reads objects or arrays as dates here.
   */
  objectInput: boolean;
  /**
   * The identifiers that name a yuga the file had before the run.
   */
  ofYugajs: ReadonlySet<object>;
  change: () => void;
  /**
   * No module is written: yuga has none of `setters`, what `set()` and `utcOffset()` come from.
   */
  bare: boolean;
  /**
   * The upgrade from yugajs 0.5: what is read as a date rolls over in 0.6 too, and with `keep` the
   * numbers that count differently (months, weekdays) may be 0.6's already: they stay, reported.
   */
  upgrade?: {
    keep: ((path: ASTPath<Node>) => void) | undefined;
    /**
     * All that the call at `path` reads as dates, instead of Day.js's positions and rewrites.
     */
    inputs: (path: ASTPath<Node>) => Loose[];
  };
}

const nameOf = (node: Loose): string | undefined =>
  node?.type === "Identifier" ? node.name : undefined;
const textOf = (node: Loose): string | undefined =>
  node?.type === "StringLiteral" || (node?.type === "Literal" && typeof node.value === "string")
    ? node.value
    : node?.type === "TemplateLiteral" && node.expressions.length === 0
      ? node.quasis[0]?.value.cooked // cspell:disable-line
      : undefined;
const numberOf = (node: Loose): number | undefined => {
  if (node?.type === "UnaryExpression" && node.operator === "-") {
    const value = numberOf(node.argument);
    return value === undefined ? undefined : -value;
  }
  return (node?.type === "NumericLiteral" || node?.type === "Literal") &&
    typeof node.value === "number"
    ? node.value
    : undefined;
};
const isMember = (node: Loose): boolean =>
  node?.type === "MemberExpression" || node?.type === "OptionalMemberExpression";
// NOTE: An expression that can be written twice: no call, no assignment.
const isPure = (node: Loose): boolean =>
  node.type === "Identifier" ||
  node.type === "ThisExpression" ||
  (node.type === "TSNonNullExpression" && isPure(node.expression)) ||
  (isMember(node) &&
    isPure(node.object) &&
    (!node.computed || /Literal$|^Identifier$/.test(node.property.type)));

/**
 * Whether the statement of `path` already has a TODO: a second run adds no other.
 */
const noted = (path: ASTPath<Node>): boolean => {
  for (let up: ASTPath<Node> | null = path; up !== null; up = up.parent) {
    if ((up.node as Loose).comments?.some((each: Loose) => each.value.includes("TODO(yuga)"))) {
      return true;
    }
  }
  return false;
};

/**
 * Whether an identifier only names a property: `r.h`, `{ h: 2 }`.
 */
const isName = (path: ASTPath<Node>): boolean => {
  const parent: Loose = path.parent.node;
  return isMember(parent)
    ? parent.property === path.node && !parent.computed
    : /^(Object)?Property$/.test(parent.type) &&
        parent.key === path.node &&
        parent.value !== path.node &&
        !parent.shorthand &&
        !parent.computed;
};

const needsSetters =
  'needs set() here, of the setters addon (yuga.with(setters), from "yugajs/addons"): rewrite this call.';

export const rewriteFields = ({
  j,
  root,
  isDate,
  isMixed,
  isFactory,
  bindingOf,
  flag,
  objectInput,
  ofYugajs,
  change,
  bare,
  upgrade,
}: FieldsContext): {
  isDuration: (path: ASTPath<Node>, node: Loose) => boolean;
  /**
   * The objects and arrays rewritten.
   */
  converted: WeakSet<object>;
} => {
  const literal = (value: number): Loose =>
    value < 0 ? j.unaryExpression("-", j.numericLiteral(-value)) : j.numericLiteral(value);
  const plus = (node: Loose, amount: number): Loose => {
    const value = numberOf(node);
    return value === undefined
      ? j.binaryExpression(amount < 0 ? "-" : "+", node, j.numericLiteral(Math.abs(amount)))
      : literal(value + amount);
  };
  const call = (object: Loose, method: string, ...args: Loose[]): Loose =>
    j.callExpression(j.memberExpression(object, j.identifier(method)), args);
  // NOTE: How many `set()` calls were written, of those a bare yuga can't have.
  let written = 0;
  const set = (object: Loose, unit: string, value: Loose): Loose => {
    written++;
    return call(object, "set", j.stringLiteral(unit), value);
  };

  /**
   * Whether `node` is a duration: made by `dayjs.duration`, or typed as one.
   */
  const isDuration = (path: ASTPath<Node>, node: Loose, seen = new Set<Loose>()): boolean => {
    switch (node.type) {
      case "TSNonNullExpression":
      case "ParenthesizedExpression":
        return isDuration(path, node.expression, seen);
      case "MemberExpression":
      case "OptionalMemberExpression":
        return !node.computed && durationNames.has(nameOf(node.property) ?? "");
      case "CallExpression":
      case "OptionalCallExpression": {
        const { callee } = node;
        if (!isMember(callee)) {
          return false;
        }
        if (nameOf(callee.property) === "duration") {
          return true;
        }
        // NOTE: A duration's methods that give a duration.
        return (
          /^(add|subtract|clone|locale|abs)$/.test(nameOf(callee.property) ?? "") &&
          isDuration(path, callee.object, seen)
        );
      }
      case "Identifier": {
        if (destructured.has(node.name)) {
          return true;
        }
        const binding = bindingOf(path, node.name);
        if (binding === undefined || seen.has(binding.node)) {
          return false;
        }
        seen.add(binding.node);
        const type = binding.node.typeAnnotation?.typeAnnotation?.typeName;
        if ((type?.right ?? type)?.name === "Duration") {
          return true;
        }
        const declarator = binding.parent?.node;
        return (
          declarator?.type === "VariableDeclarator" &&
          declarator.init != null &&
          isDuration(binding.parent, declarator.init, seen)
        );
      }
      default:
        return false;
    }
  };

  // NOTE: The properties of the file that hold a duration, by name: `this.span`, `a.span`.
  const durationNames = new Set<string>();
  const destructured = new Set<string>();
  root.find(j.Node).forEach((path) => {
    const node: Loose = path.node;
    let held: string | undefined;
    if (node.type === "TSPropertySignature") {
      const type = node.typeAnnotation?.typeAnnotation?.typeName;
      held = (type?.right ?? type)?.name === "Duration" ? nameOf(node.key) : undefined;
    } else if (/^(ClassProperty|PropertyDefinition|ObjectProperty|Property)$/.test(node.type)) {
      const type = node.typeAnnotation?.typeAnnotation?.typeName;
      held =
        (type?.right ?? type)?.name === "Duration" || (node.value && isDuration(path, node.value))
          ? nameOf(node.key)
          : undefined;
    } else if (node.type === "AssignmentExpression" && isMember(node.left)) {
      held = isDuration(path, node.right) ? nameOf(node.left.property) : undefined;
    }
    if (held !== undefined) {
      durationNames.add(held);
    }
  });
  root.find(j.ObjectPattern).forEach(({ node }) => {
    for (const property of node.properties as Loose[]) {
      const local = nameOf(property.value);
      if (local !== undefined && durationNames.has(nameOf(property.key) ?? "")) {
        destructured.add(local);
      }
    }
  });

  /**
   * Whether `node` is a chain of a yuga the file had before the run.
   */
  const isYugajs = (path: ASTPath<Node>, node: Loose, seen = new Set<object>()): boolean => {
    let current = node;
    while (current.object ?? current.callee ?? current.expression) {
      current = current.object ?? current.callee ?? current.expression;
    }
    if (ofYugajs.has(current)) {
      return true;
    }
    if (current.type !== "Identifier") {
      return false;
    }
    const binding = bindingOf(path, current.name);
    const declarator = binding?.parent?.node;
    if (
      declarator?.type !== "VariableDeclarator" ||
      declarator.init == null ||
      seen.has(binding.node)
    ) {
      return false;
    }
    seen.add(binding.node);
    return isYugajs(binding.parent, declarator.init, seen);
  };

  const onFactory = (path: ASTPath<Node>, node: Loose): boolean =>
    node.type === "Identifier" && isFactory(path, node.name);

  /**
   * Whether `node` starts at a library with methods of these names: `z.date()` is not a date's.
   */
  const fromPackage = (node: Loose): boolean => {
    let current = node;
    while (current.object ?? current.callee) {
      current = current.object ?? current.callee;
    }
    return root
      .find(j.ImportDeclaration)
      .nodes()
      .some(
        (declaration: Loose) =>
          /^(zod|yup|joi|@hapi\/joi|valibot|faker|@faker-js\/faker)(\/|$)/.test(
            String(declaration.source.value)
          ) && declaration.specifiers?.some((item: Loose) => item.local.name === nameOf(current))
      );
  };

  // A method of a date passed around without being called: in yugajs it's the value.
  root.find(j.MemberExpression).forEach((path) => {
    const node: Loose = path.node;
    const parent: Loose = path.parent.node;
    const name = node.computed ? undefined : nameOf(node.property);
    if (
      name === undefined ||
      !Object.hasOwn(fields, name) ||
      (String(parent.type).endsWith("CallExpression") && parent.callee === node) ||
      (parent.type === "AssignmentExpression" && parent.left === node) ||
      onFactory(path, node.object) ||
      isYugajs(path, node.object) ||
      !isDate(path, node.object)
    ) {
      return;
    }
    flag(
      path,
      "field-reference",
      `${name} is a method in Day.js and a property (${fields[name]!.property}) in yugajs, this isn't a function any more: write (date) => date.${fields[name]!.property}.`
    );
  });

  /**
   * The call that does what Day.js's setter of `method` does with `value`, or a TODO.
   */
  const setter = (path: ASTPath<Node>, object: Loose, method: string, value: Loose): Loose => {
    const field = fields[method]!;
    const number = numberOf(value);
    const fits =
      field.set === "any" ||
      (field.set !== undefined &&
        number !== undefined &&
        Number.isInteger(number) &&
        number >= field.set[0] &&
        number <= field.set[1]);
    // NOTE: A value read from the same field of a date is in its range.
    const same =
      field.set !== undefined &&
      field.add !== "day" &&
      isMember(value) &&
      nameOf(value.property) === field.property &&
      field.read === undefined &&
      isDate(path, value.object);
    const readBack =
      field.read === "minusOne" &&
      value.type === "BinaryExpression" &&
      value.operator === "-" &&
      numberOf(value.right) === 1 &&
      isMember(value.left) &&
      nameOf(value.left.property) === field.property &&
      isDate(path, value.left.object);
    if (fits || same || readBack) {
      if (method === "weekday") {
        return set(object, field.property, oneMore(path, value));
      }
      if (method === "month") {
        return set(object, field.property, readBack ? value.left : oneMore(path, value));
      }
      return set(object, field.property, value);
    }
    if (textOf(value) !== undefined) {
      flag(path, "field-set", `${method}("text") is not a number set() takes: rewrite this call.`);
      return undefined;
    }
    if (method === "month") {
      // NOTE: January has 31 days, so no day is lost on the way.
      return call(set(object, "month", literal(1)), "add", value, j.stringLiteral("month"));
    }
    if (method === "date") {
      return call(set(object, "day", literal(1)), "add", plus(value, -1), j.stringLiteral("day"));
    }
    if (field.add !== undefined) {
      if (!isPure(object)) {
        flag(
          path,
          "field-set",
          `${method}(value) rolls over in Day.js, keep the date in a variable d and use d.add(value - <its ${field.property}>, "${field.add}").`
        );
        return undefined;
      }
      let current: Loose = j.memberExpression(object, j.identifier(field.property));
      if (method === "day") {
        current = j.binaryExpression("%", current, j.numericLiteral(7));
      } else if (field.read === "minusOne") {
        current = plus(current, -1);
      }
      let amount: Loose = j.binaryExpression("-", value, current);
      if (method === "week" || method === "isoWeek") {
        amount = j.binaryExpression("*", amount, j.numericLiteral(7));
      } else if (method === "quarter") {
        amount = j.binaryExpression("*", amount, j.numericLiteral(3));
      }
      return call(object, "add", amount, j.stringLiteral(field.add));
    }
    flag(
      path,
      "field-set",
      `Day.js rolls over a value of ${method}() out of its range, set() clamps it: check the value, or use add().`
    );
    return set(object, field.property, value);
  };

  /**
   * Day.js's value of the field, read from the property.
   */
  const getter = (member: Loose, method: string): Loose => {
    const field = fields[method]!;
    const object = member.object;
    member.property = j.identifier(field.property);
    member.computed = false;
    if (method === "isoWeeksInYear") {
      // NOTE: Of the calendar year: July is always in the week year of the same number.
      member.object = set(object, "month", literal(7));
    }
    if (field.read === "minusOne") {
      return plus(member, -1);
    }
    return field.read === "sundayZero"
      ? j.binaryExpression("%", member, j.numericLiteral(7))
      : member;
  };

  /**
   * Puts `next` where `path` is, `x.month() + 1` is the property itself.
   */
  const put = (at: ASTPath<Node>, next: Loose): void => {
    let path = at;
    next.comments = (path.node as Loose).comments;
    // NOTE: `d.month()!` would be `d.month - 1!`, and what is read is never missing.
    while (path.parent.node.type === "TSNonNullExpression") {
      path = path.parent;
    }
    const parent: Loose = path.parent.node;
    change();
    if (
      next.type === "BinaryExpression" &&
      next.operator === "-" &&
      numberOf(next.right) === 1 &&
      parent.type === "BinaryExpression" &&
      parent.operator === "+" &&
      parent.left === path.node &&
      numberOf(parent.right) === 1
    ) {
      next.left.comments = [
        ...(parent.comments ?? []),
        ...(parent.right.comments ?? []).map((comment: Loose) =>
          j.commentBlock(comment.value, false, true)
        ),
      ];
      path.parent.replace(next.left);
      return;
    }
    path.replace(next);
  };

  /**
   * The number `node` is known to be: a literal, a text of one, or a const of the file.
   */
  const numberFrom = (path: ASTPath<Node>, node: Loose): number | undefined => {
    const text = textOf(node);
    if (text !== undefined) {
      return /^-?\d+$/.test(text) ? Number(text) : undefined;
    }
    if (node.type !== "Identifier") {
      return numberOf(node);
    }
    const declarator = bindingOf(path, node.name)?.parent;
    return declarator?.node.type === "VariableDeclarator" &&
      declarator.parent.node.kind === "const" &&
      declarator.node.init != null
      ? numberOf(declarator.node.init)
      : undefined;
  };

  // NOTE: Whether `node` can be the number of a month or a weekday: not a text, a timestamp, a date
  // or a list, which an added 1 would corrupt.
  const isNumbered = (path: ASTPath<Node>, node: Loose, seen = new Set<Loose>()): boolean => {
    const text = textOf(node);
    if (text !== undefined) {
      return /^\d{1,2}$/.test(text);
    }
    const number = numberOf(node);
    if (number !== undefined) {
      return Math.abs(number) < 1000;
    }
    const numbered = (next: Loose): boolean => isNumbered(path, next, seen);
    switch (node.type) {
      case "ConditionalExpression":
        return numbered(node.consequent) && numbered(node.alternate);
      case "LogicalExpression":
        return numbered(node.left) && numbered(node.right);
      case "TSAsExpression":
      case "TSSatisfiesExpression":
      case "TSNonNullExpression":
      case "ParenthesizedExpression":
        return numbered(node.expression);
      case "Identifier": {
        const binding = bindingOf(path, node.name);
        if (binding === undefined || seen.has(binding.node)) {
          return node.name !== "undefined";
        }
        seen.add(binding.node);
        const type = binding.node.typeAnnotation?.typeAnnotation?.type;
        if (/^TS(String|Boolean|Array)/.test(type ?? "")) {
          return false;
        }
        const declarator = binding.parent?.node;
        return declarator?.type === "VariableDeclarator" &&
          declarator.id === binding.node &&
          declarator.init &&
          binding.parent.parent.node.kind === "const"
          ? isNumbered(binding.parent, declarator.init, seen)
          : true;
      }
      default:
        return (
          !/^(Array|Object|New|ArrowFunction|Function)Expression$|^(Template|Boolean|Null)Literal$/.test(
            node.type
          ) && !isDate(path, node)
        );
    }
  };

  // NOTE: The one place a 1 is added to a month or a weekday.
  const oneMore = (path: ASTPath<Node>, node: Loose): Loose => {
    if (isNumbered(path, node)) {
      return plus(node, 1);
    }
    flag(
      path,
      "field-array",
      "this isn't a number, so no 1 was added: yugajs's months count from 1, Day.js's from 0."
    );
    return node;
  };

  /**
   * Whether `value` is the field of a date as yugajs reads it.
   */
  const reads = (path: ASTPath<Node>, value: Loose, property: string): boolean =>
    isMember(value) && nameOf(value.property) === property && isDate(path, value.object);

  // NOTE: yugajs constrains objects, arrays and `set()` like Temporal, nothing rolls over.
  const clamped = (path: ASTPath<Node>, unit: string): void =>
    flag(
      path,
      "field-range",
      `Day.js rolls a ${unit} past its range over, yugajs clamps it (a month or day below 1 is invalid, a text is not added to): check this value.`
    );

  /**
   * A month of Day.js's object or array, counted from 1.
   */
  const month = (path: ASTPath<Node>, value: Loose): { next: Loose; index?: number } => {
    // NOTE: `d.month()` is `d.month - 1` by now.
    if (
      value.type === "BinaryExpression" &&
      value.operator === "-" &&
      numberOf(value.right) === 1 &&
      reads(path, value.left, "month")
    ) {
      return { next: value.left };
    }
    const index = numberFrom(path, value);
    const fits = index !== undefined && Number.isInteger(index) && index >= 0 && index <= 11;
    if (!fits) {
      clamped(path, "month");
    }
    const next = textOf(value) !== undefined && index !== undefined ? literal(index) : value;
    return { next: oneMore(path, next), index: fits ? index : undefined };
  };

  const sourceOf = (node: Loose): string => j(node).toSource();

  /**
   * The date whose month and year these are, if they are one date's.
   */
  const dateOf = (path: ASTPath<Node>, year: Loose, second: Loose): string | undefined =>
    year &&
    second &&
    reads(path, year, "year") &&
    reads(path, second, "month") &&
    sourceOf(year.object) === sourceOf(second.object)
      ? sourceOf(year.object)
      : undefined;

  /**
   * Flags a day of the month that is not in every month it can be in.
   */
  const day = (
    path: ASTPath<Node>,
    value: Loose,
    inMonth?: number,
    year?: number,
    from?: string
  ): void => {
    // NOTE: The day of the same date as the month and the year exists.
    if (from !== undefined && reads(path, value, "day") && sourceOf(value.object) === from) {
      return;
    }
    const last =
      inMonth === undefined ? 28 : new Date(Date.UTC(year ?? 2023, inMonth + 1, 0)).getUTCDate();
    const number = numberFrom(path, value);
    const fits =
      number === undefined
        ? last === 31 && reads(path, value, "day")
        : Number.isInteger(number) && number >= 1 && number <= last;
    if (!fits) {
      clamped(path, "day");
    }
  };

  /**
   * The object Day.js's `objectSupport` reads, in yugajs's keys and months. `add` has no months to
   * shift.
   */
  const keys = (path: ASTPath<Node>, object: Loose, mode: "input" | "set" | "add"): void => {
    converted.add(object);
    const found: { property: Loose; key: string }[] = [];
    for (const property of object.properties) {
      if (!/^(Object)?Property$/.test(property.type) || property.computed) {
        if (mode !== "add") {
          flag(
            path,
            "field-object",
            "months are 1 to 12 and the day of the month is `day` in yugajs's objects, months from 0 in Day.js's: check what is spread into this one."
          );
        }
        continue;
      }
      found.push({ property, key: nameOf(property.key) ?? textOf(property.key) ?? "" });
    }
    const rename = (property: Loose, name: string): void => {
      property.key = j.identifier(name);
      property.shorthand = false;
      change();
    };
    if (mode === "add") {
      // NOTE: 0.5 added days for them.
      if (upgrade) {
        for (const { property, key } of found) {
          if (/^dates?$/.test(key)) {
            rename(property, key === "date" ? "day" : "days");
          }
        }
        return;
      }
      if (found.some(({ key }) => dateKeys.has(key))) {
        flag(
          path,
          "field-object",
          'Day.js adds milliseconds for a "date" key, yugajs has no such unit: use `day` or `millisecond`, whichever is meant.'
        );
      }
      return;
    }
    let inMonth: number | undefined;
    let year: number | undefined;
    let yearNode: Loose;
    let monthNode: Loose;
    for (const { property, key } of found) {
      if (monthKeys.has(key)) {
        const { next, index } = month(path, property.value);
        inMonth = index;
        monthNode = next;
        rename(property, "month");
        property.value = next;
      } else if (/^(y|years?)$/.test(key)) {
        year = numberFrom(path, property.value);
        yearNode = property.value;
      }
    }
    for (const { property, key } of found) {
      const value = property.value;
      const time = /^(hour|minute|second|millisecond|ms|[hms])s?$/.test(key)
        ? fields[unitOf(key) ?? ""]
        : undefined;
      if (dateKeys.has(key)) {
        day(path, value, inMonth, year, dateOf(path, yearNode, monthNode));
        rename(property, "day");
      } else if (weekdayKeys.has(key)) {
        flag(
          path,
          "field-object",
          `"${key}" is the day of the month in yugajs's objects, the weekday in Day.js's set() (and nothing when parsing).`
        );
      } else if (time !== undefined) {
        // NOTE: Parsing rolls a time over in both, set() clamps it.
        const number = numberOf(value);
        const [min, max] = time.set as readonly [number, number];
        if (
          mode === "set" &&
          !reads(path, value, time.property) &&
          !(number !== undefined && number >= min && number <= max)
        ) {
          clamped(path, time.property);
        }
      } else if (key === "month" || monthKeys.has(key) || /^(y|years?)$/.test(key)) {
        continue;
      } else {
        flag(
          path,
          "field-object",
          `check the key "${key}": months are 1 to 12 and the day of the month is \`day\` in yugajs's objects.`
        );
      }
    }
  };

  /**
   * An array of Day.js's `arraySupport`: the month is the second, the day the third.
   */
  const items = (path: ASTPath<Node>, array: Loose): void => {
    const [year, value, third] = array.elements;
    if (array.elements.some((item: Loose) => item?.type === "SpreadElement")) {
      flag(path, "field-array", "yugajs's arrays have months from 1, Day.js's months from 0.");
      return;
    }
    let inMonth: number | undefined;
    if (value) {
      const { next, index } = month(path, value);
      inMonth = index;
      array.elements[1] = next;
      change();
    }
    if (third) {
      const from = dateOf(path, year, array.elements[1]);
      day(path, third, inMonth, year ? numberFrom(path, year) : undefined, from);
    }
  };

  /**
   * The arguments of a call that Day.js reads as dates.
   */
  const inputsOf = (path: ASTPath<Node>): number[] => {
    const { callee } = path.node as Loose;
    if (callee.type === "Identifier") {
      return isFactory(path, callee.name) ? [0] : [];
    }
    if (!isMember(callee) || callee.computed) {
      return [];
    }
    const method = nameOf(callee.property) ?? "";
    if (onFactory(path, callee.object)) {
      return method === "utc" || method === "tz" ? [0] : [];
    }
    if (!isDate(path, callee.object) || isDuration(path, callee.object)) {
      return [];
    }
    if (method === "isBetween") {
      return [0, 1];
    }
    return /^(isSame|isBefore|isAfter|isSameOrBefore|isSameOrAfter|diff|from|to)$/.test(method)
      ? [0]
      : [];
  };

  /**
   * Whether `path` is read as a date and as nothing else.
   */
  const isInput = (path: ASTPath<Node>): boolean => {
    let current = path;
    while (/^(Conditional|Logical|TSAs|TSNonNull)/.test(current.parent.node.type)) {
      current = current.parent;
    }
    const parent: Loose = current.parent.node;
    if (!String(parent.type).endsWith("CallExpression")) {
      return false;
    }
    const at = parent.arguments.indexOf(current.node);
    return (
      !isYugajs(current.parent, parent.callee) &&
      (upgrade
        ? upgrade.inputs(current.parent).includes(current.node)
        : inputsOf(current.parent).includes(at))
    );
  };

  // NOTE: The types that are no object and no array.
  const isScalarType = (type: Loose): boolean =>
    /^TS(String|Number|Null|Undefined)Keyword$|^TSLiteralType$/.test(type.type) ||
    (type.type === "TSUnionType" && type.types.every(isScalarType)) ||
    (type.type === "TSTypeReference" &&
      /^(Date|Dayjs|Yuga)$/.test((type.typeName.right ?? type.typeName).name));

  const isScalar = (path: ASTPath<Node>, node: Loose): boolean =>
    /Literal$|^(BinaryExpression|UnaryExpression)$/.test(node.type) ||
    nameOf(node) === "undefined" ||
    (node.type === "NewExpression" && nameOf(node.callee) === "Date") ||
    (node.type === "CallExpression" &&
      (/^(String|Number|parseInt|parseFloat)$/.test(nameOf(node.callee) ?? "") ||
        /^(now|getTime|valueOf|toISOString|toString|toJSON|format|trim|join|unix)$/.test(
          nameOf(node.callee.property) ?? ""
        ))) ||
    isDate(path, node);

  const builtAway = (path: ASTPath<Node>): void => {
    const { callee, arguments: args } = path.node as Loose;
    const zoned = args.length === 2 && isMember(callee) && nameOf(callee.property) === "tz";
    flag(
      path,
      "field-input",
      `Day.js reads an object or array with months from 0, yugajs with months from 1: if this can be one, count its month from 1${zoned ? " and write yuga(x).tz(zone): yuga.tz reads its time in the zone, Day.js in the system's and then converts" : ""}.`
    );
  };

  // The objects and arrays already in yugajs's numbers.
  const converted = new WeakSet<object>();

  /**
   * Rewrites what `value`, read as a date by the call at `path`, is made of, or flags it.
   */
  const input = (path: ASTPath<Node>, value: Loose, seen = new Set<object>()): void => {
    if (converted.has(value)) {
      return;
    }
    switch (value.type) {
      case "ObjectExpression":
        converted.add(value);
        keys(path, value, "input");
        return;
      case "ArrayExpression":
        converted.add(value);
        items(path, value);
        return;
      case "ConditionalExpression":
        input(path, value.consequent, seen);
        input(path, value.alternate, seen);
        return;
      case "LogicalExpression":
        input(path, value.left, seen);
        input(path, value.right, seen);
        return;
      case "TSAsExpression":
      case "TSSatisfiesExpression":
      case "TSNonNullExpression":
      case "ParenthesizedExpression":
        input(path, value.expression, seen);
        return;
      case "SpreadElement":
        builtAway(path);
        return;
      case "Identifier":
        break;
      default:
        return;
    }
    const binding = bindingOf(path, value.name);
    if (binding === undefined || seen.has(binding.node)) {
      return;
    }
    seen.add(binding.node);
    const declarator = binding.parent?.node;
    // NOTE: A loop over a list of texts and numbers.
    const loop = binding.parent?.parent?.parent?.node;
    if (
      loop?.type === "ForOfStatement" &&
      loop.right.type === "ArrayExpression" &&
      loop.right.elements.every((item: Loose) => isScalar(path, item))
    ) {
      return;
    }
    const type = binding.node.typeAnnotation?.typeAnnotation;
    if (type !== undefined && type !== null && isScalarType(type)) {
      return;
    }
    if (
      declarator?.type === "VariableDeclarator" &&
      declarator.id === binding.node &&
      declarator.init != null &&
      binding.parent.parent.node.kind === "const"
    ) {
      let init = declarator.init;
      while (/^(TSAs|TSSatisfies)Expression$/.test(init.type)) {
        init = init.expression;
      }
      if (/^(Object|Array|Conditional|Logical)Expression$/.test(init.type)) {
        // NOTE: An importer of an exported one reads it too.
        const exported = binding.parent.parent.parent.node.type === "ExportNamedDeclaration";
        const onlyInput = root
          .find(j.Identifier, { name: value.name })
          .paths()
          .filter((other: Loose) => !isName(other))
          .every(
            (other: Loose) =>
              other.node === binding.node ||
              bindingOf(other, value.name)?.node !== binding.node ||
              isInput(other)
          );
        if (onlyInput && !exported) {
          input(binding.parent, init, seen);
        } else {
          builtAway(path);
        }
        return;
      }
      if (init.type === "Identifier") {
        input(binding.parent, init, seen);
        return;
      }
      if (objectInput && !isScalar(binding.parent, init)) {
        builtAway(path);
      }
      return;
    }
    const byDefault: Loose = binding.parent?.node;
    if (
      objectInput &&
      !(byDefault?.type === "AssignmentPattern" && isScalar(binding.parent, byDefault.right))
    ) {
      builtAway(path);
    }
  };

  /**
   * Whether `value` is an object or an array, written here or in a const of the file.
   */
  const isListed = (path: ASTPath<Node>, value: Loose): boolean => {
    if (value.type !== "Identifier") {
      return /^(Object|Array)Expression$/.test(value.type);
    }
    const declarator = bindingOf(path, value.name)?.parent?.node;
    return (
      declarator?.type === "VariableDeclarator" &&
      /^(Object|Array)Expression$/.test(declarator.init?.type ?? "")
    );
  };

  // NOTE: The one way an object or array given as a date is converted, or listed and left.
  const read = (path: ASTPath<Node>, value: Loose): void => {
    if (!upgrade?.keep) {
      input(path, value);
    } else if (isListed(path, value)) {
      upgrade.keep(path);
    }
  };

  const calls = root.find(j.CallExpression).paths().toReversed();
  for (const path of calls) {
    const node: Loose = path.node;
    const { callee, arguments: args } = node;
    const [first] = args;

    if (isYugajs(path, callee)) {
      // NOTE: A getter called on it is Day.js's still, in a file that follows a converted module.
      const name = isMember(callee) ? (nameOf(callee.property) ?? "") : "";
      if (Object.hasOwn(fields, name) && args.length <= 1 && !noted(path)) {
        flag(
          path,
          "field-unconverted",
          `${name}() is the property ${fields[name]!.property} in yugajs.`
        );
      }
      continue;
    }

    const dates = upgrade ? upgrade.inputs(path) : inputsOf(path).map((at) => args[at]);
    for (const value of dates) {
      if (value !== undefined) {
        read(path, value);
      }
    }
    // NOTE: Day.js reads an object or array of `tz` in the system's zone and then converts,
    // yugajs's `tz` reads its wall-clock time in the zone.
    if (
      !upgrade &&
      args.length === 2 &&
      isMember(callee) &&
      nameOf(callee.property) === "tz" &&
      onFactory(path, callee.object) &&
      isListed(path, first)
    ) {
      put(path, call(j.callExpression(callee.object, [first]), "tz", args[1]));
      continue;
    }
    if (
      !upgrade &&
      isMember(callee) &&
      /^(max|min)$/.test(nameOf(callee.property) ?? "") &&
      onFactory(path, callee.object)
    ) {
      for (const item of args.flatMap((arg: Loose) => arg.elements ?? [arg])) {
        if (item?.type === "ObjectExpression") {
          input(path, item);
        }
      }
    }
    if (!isMember(callee) || callee.computed || onFactory(path, callee.object)) {
      continue;
    }
    const method = nameOf(callee.property) ?? "";
    const { object } = callee;
    const spread = args.some((item: Loose) => item.type === "SpreadElement");
    const optional =
      node.type === "OptionalCallExpression" || callee.type === "OptionalMemberExpression";

    if ((method === "weeks" || method === "isoWeeks") && !isDuration(path, object)) {
      flag(
        path,
        "weeks-plural",
        "weeks() and isoWeeks() are plural getters, yuga has none: use localeWeek and weekOfYear."
      );
      continue;
    }

    if (isDuration(path, object)) {
      const unit = textOf(first);
      if (durationFields.has(method) && args.length === 0) {
        put(path, callee);
      } else if (method === "locale" && args.length === 0) {
        callee.property = j.identifier("localeName");
        put(path, callee);
      } else if (
        method === "get" &&
        (upgrade ? /^dates?$/i : /^(d|D|date|dates)$/).test(unit ?? "")
      ) {
        args[0] = j.stringLiteral("day");
        change();
      }
      continue;
    }

    // NOTE: "date" and "D" are gone as units, a boundary's unit is the day.
    if (boundaries.has(method) && (!upgrade || isDate(path, object))) {
      const at = method === "isBetween" ? 2 : method.startsWith("is") ? 1 : 0;
      if ((upgrade ? /^dates?$/i : /^(D|[Dd][Aa][Tt][Ee][Ss]?)$/).test(textOf(args[at]) ?? "")) {
        args[at] = j.stringLiteral("day");
        change();
      }
    }

    const dated = isDate(path, object);
    // NOTE: A date in some cases only is left, with a TODO where Day.js's call isn't yugajs's.
    const converts =
      (/^(add|subtract|set)$/.test(method) && first?.type === "ObjectExpression") ||
      (/^(toObject|toArray|utcOffset|locale)$/.test(method) && args.length === 0) ||
      (/^(isSame|isBefore|isAfter|isSameOrBefore|isSameOrAfter|isBetween|diff|from|to)$/.test(
        method
      ) &&
        args.some((item: Loose) => /^(Object|Array)Expression$/.test(item.type)));
    if (converts && isMixed(path, object)) {
      flag(
        path,
        "field-unknown",
        `if this is a date: ${method}() reads or gives Day.js's numbers, yugajs's differ.`
      );
      continue;
    }
    if (
      dated &&
      (method === "add" || method === "subtract") &&
      first?.type === "ObjectExpression"
    ) {
      keys(path, first, "add");
      continue;
    }

    // `get` and `set` by a unit are the getters and setters.
    let name = method;
    let values: Loose[] = args;
    if ((method === "get" && args.length === 1) || (method === "set" && args.length === 2)) {
      const unit = textOf(first);
      // NOTE: "D" is the day of the month in 0.6 as in 0.5.
      if (upgrade && unit === "D") {
        continue;
      }
      const known = unit === undefined ? undefined : unitOf(unit);
      // NOTE: Every other unit reads the same in 0.6, which has no "date".
      if (upgrade?.keep && known !== "date") {
        if (known === "month" || known === "day") {
          upgrade.keep(path);
        }
        continue;
      }
      if (!dated) {
        const differs =
          known === "month"
            ? "counts from 1 in yugajs, from 0 in Day.js"
            : known === "day"
              ? "is the day of the month in yugajs, the weekday in Day.js"
              : known === "date"
                ? 'is no unit of get() and set() in yugajs, use "day"'
                : undefined;
        if (differs !== undefined && !fromPackage(object)) {
          flag(path, "field-unknown", `if this is a date: "${unit}" ${differs}.`);
        }
        continue;
      }
      // NOTE: A unit only 0.6 has, such as "dayOfYear".
      if (known === undefined && upgrade && unit !== undefined) {
        continue;
      }
      if (known === undefined) {
        flag(
          path,
          "field-unit",
          `check the unit of ${method}(): in yugajs months count from 1, "day" is the day of the month and "dayOfWeek" (Monday 1) the weekday, "date" is gone.`
        );
        continue;
      }
      name = known;
      values = args.slice(1);
    } else if (method === "set" && args.length === 1 && dated) {
      if (upgrade?.keep) {
        upgrade.keep(path);
      } else if (first.type === "ObjectExpression") {
        keys(path, first, "set");
      } else {
        flag(
          path,
          "field-object",
          "months are 1 to 12 and the day of the month is `day` in set()."
        );
      }
      continue;
    }

    // NOTE: In a file that may be 0.6's, these are read as 0.6 gives them.
    if (dated && !upgrade?.keep && (method === "toObject" || method === "toArray")) {
      flag(
        path,
        "field-convert",
        method === "toObject"
          ? "toObject() gives year, month (1 to 12), day, hour, minute, second, millisecond in yugajs, not years, months (0 to 11), date, hours, …: check the reads of it."
          : "toArray()'s month is 1 to 12 in yugajs, 0 to 11 in Day.js: check the reads of it."
      );
      continue;
    }
    if (dated && args.length === 0 && method === "locale") {
      callee.property = j.identifier("localeName");
      put(path, callee);
      continue;
    }
    // NOTE: `isoWeeksInYear()` is read through `set()`.
    const sets = (dated && method === "utcOffset") || method === "isoWeeksInYear";
    if (bare && dated && args.length === 0 && sets) {
      flag(path, "field-set", `${method}() ${needsSetters}`);
      continue;
    }
    if (dated && args.length === 0 && method === "utcOffset") {
      // NOTE: yugajs's `offset` is text: the minutes are how far the wall-clock time, read as UTC, is.
      if (isPure(object) && !optional) {
        put(
          path,
          call(
            call(object, "utcOffset", literal(0), j.booleanLiteral(true)),
            "diff",
            object,
            j.stringLiteral("minute")
          )
        );
      } else {
        flag(
          path,
          "field-offset",
          'utcOffset() is gone, offset is text ("-04:00"): for Day.js\'s minutes use d.utcOffset(0, true).diff(d, "minute").'
        );
      }
      continue;
    }

    // NOTE: `week()` of yugajs 0.5 is the ISO week, Day.js's is the locale's.
    if (upgrade && name === "week") {
      name = "isoWeek";
    }
    if (!Object.hasOwn(fields, name) || values.length > 1) {
      continue;
    }
    const field = fields[name]!;
    if (!dated) {
      if (method !== "get" && method !== "set" && !fromPackage(object)) {
        flag(
          path,
          "field-unknown",
          `if this is a date: ${method}() is the property ${field.property} in yugajs${field.read ? ", which counts differently" : ""}, set with set().`
        );
      }
      continue;
    }
    if (spread) {
      flag(path, "field-set", `${method}() is the property ${field.property} in yugajs.`);
      continue;
    }
    if (optional && (values.length > 0 || field.read !== undefined || name === "isoWeeksInYear")) {
      flag(
        path,
        "field-optional",
        `${method}() on a date that may be missing: ${field.property} is a property in yugajs${field.read ? " that counts differently" : ""}, rewrite this by hand.`
      );
      continue;
    }
    if (values.length === 0) {
      put(path, getter(callee, name));
      continue;
    }
    const before = written;
    const next = setter(path, object, name, values[0]);
    if (bare && next !== undefined && written > before) {
      flag(path, "field-set", `${method}() ${needsSetters}`);
    } else if (next !== undefined) {
      put(path, next);
    }
  }
  return { isDuration, converted };
};
