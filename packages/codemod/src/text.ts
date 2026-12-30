import type { ASTPath, AssignmentExpression, JSCodeshift, Node } from "jscodeshift";
import type { Annotated } from "./dates.ts";

/**
 * The fields of a parser's node that are read here.
 */
// oxlint-disable-next-line typescript/no-explicit-any -- the nodes of two parsers
type Loose = any;

export interface TextContext {
  j: JSCodeshift;
  root: ReturnType<JSCodeshift>;
  annotated: Annotated;
  typescript: boolean;
  isFactory: (path: ASTPath<Node>, name: string) => boolean;
  /**
   * Whether `node` is a chain that starts at the factory.
   */
  rooted: (path: ASTPath<Node>, node: Loose) => boolean;
  returnsDate: (path: ASTPath<Node>, name: string) => boolean;
  bindingOf: (path: ASTPath<Node>, name: string) => Loose;
  reassigned: Map<object, ASTPath<AssignmentExpression>[]>;
  flag: (path: ASTPath<Node>, code: string, message: string) => void;
  zoneNames: (line: number) => void;
  change: () => void;
}

// NOTE: What gives a date, of the factory and of a date. The setters only with an argument.
const creators = new Set(["utc", "tz", "unix", "max", "min"]);
const movers = new Set("add subtract startOf endOf set clone utc local tz".split(" "));
const setters = new Set(
  "utcOffset locale year month date day hour minute second millisecond week weekday isoWeek isoWeekday dayOfYear quarter weekYear isoWeekYear".split(
    " "
  )
);
// NOTE: What gives no date: its text is left alone.
const others = new Set(
  "format get diff valueOf unix toISOString toJSON toString toUTCString toDate from to fromNow toNow calendar humanize offsetName daysInMonth".split(
    " "
  )
);

const json =
  "Day.js writes a date in JSON as toISOString() (null when invalid), yugajs as its local time with the zone";
const text = "a date as text is Day.js's toUTCString(), yugajs's is its local time with the zone";

const isMember = (node: Loose): boolean =>
  (node?.type === "MemberExpression" || node?.type === "OptionalMemberExpression") &&
  !node.computed;
const isCall = (node: Loose): boolean =>
  node?.type === "CallExpression" || node?.type === "OptionalCallExpression";
const isWrapper = (node: Loose): boolean =>
  /^(TSNonNullExpression|ParenthesizedExpression|TSAsExpression|TSSatisfiesExpression)$/.test(
    node.type
  );
const isOptional = (node: Loose): boolean =>
  node !== null &&
  typeof node === "object" &&
  (node.type.startsWith("Optional") ||
    node.optional === true ||
    isOptional(node.object ?? node.callee ?? node.expression ?? null));

const lineOf = (node: Loose): number => node.loc?.start.line ?? 0;

// NOTE: Only what changed: recast prints a node anew once it is assigned.
const replace = (holder: Loose, key: string | number, next: Loose): void => {
  if (holder[key] !== next) {
    holder[key] = next;
  }
};

/**
 * Keeps Day.js's text where a file shows that a value is a date: `toJSON()`, `toString()`,
 * `toLocaleString()`, `String()`, template literals and `JSON.stringify`.
 */
export const rewriteText = (context: TextContext): void => {
  const { j, root, annotated, isFactory, bindingOf, reassigned, flag, change } = context;

  /**
   * The declaration's value of the variable named `node`, when nothing else is set to it.
   */
  const initOf = (path: ASTPath<Node>, node: Loose) => {
    const binding = bindingOf(path, node.name);
    const declarator = binding?.parent?.node;
    return declarator?.type === "VariableDeclarator" &&
      declarator.id === binding.node &&
      declarator.init
      ? { path: binding.parent as ASTPath<Node>, node: declarator.init, binding }
      : undefined;
  };

  const isDate = (path: ASTPath<Node>, node: Loose, seen = new Set<object>()): boolean => {
    if (annotated.values.has(node)) {
      return true;
    }
    if (isWrapper(node)) {
      return isDate(path, node.expression, seen);
    }
    if (isCall(node)) {
      const { callee } = node;
      if (callee.type === "Identifier") {
        return isFactory(path, callee.name) || context.returnsDate(path, callee.name);
      }
      if (!isMember(callee)) {
        return false;
      }
      const name: string = callee.property.name;
      if (callee.object.type === "Identifier" && isFactory(path, callee.object.name)) {
        return creators.has(name);
      }
      return (
        (movers.has(name) || (setters.has(name) && node.arguments.length > 0)) &&
        isDate(path, callee.object, seen)
      );
    }
    if (node.type !== "Identifier") {
      return false;
    }
    const binding = bindingOf(path, node.name);
    if (binding === undefined || seen.has(binding.node)) {
      return false;
    }
    seen.add(binding.node);
    if (annotated.values.has(binding.node)) {
      return true;
    }
    const init = initOf(path, node);
    return (
      init !== undefined &&
      isDate(init.path, init.node, seen) &&
      (reassigned.get(binding.node) ?? []).every((assigned) => {
        const value: Loose = assigned.node.right;
        // NOTE: `d = d.add(1, "day")`.
        return isDate(assigned, value, new Set(seen)) || value.callee?.object?.name === node.name;
      })
    );
  };

  const isDuration = (path: ASTPath<Node>, node: Loose, seen = new Set<object>()): boolean => {
    if (isWrapper(node)) {
      return isDuration(path, node.expression, seen);
    }
    if (isCall(node) && isMember(node.callee)) {
      const { object, property } = node.callee;
      if (property.name === "duration") {
        return context.rooted(path, object);
      }
      return (
        /^(add|subtract|clone|abs|locale)$/.test(property.name) && isDuration(path, object, seen)
      );
    }
    if (node.type !== "Identifier" || seen.has(node)) {
      return false;
    }
    const init = initOf(path, node);
    return init !== undefined && isDuration(init.path, init.node, seen.add(node));
  };

  // NOTE: A parameter or a variable typed as a date and nothing else (no `null`, not optional).
  const typedName = (path: ASTPath<Node>, node: Loose): boolean => {
    const binding = node.type === "Identifier" ? bindingOf(path, node.name) : undefined;
    return (
      binding !== undefined &&
      annotated.values.has(binding.node) &&
      !binding.node.optional &&
      binding.node.typeAnnotation?.typeAnnotation?.type === "TSTypeReference"
    );
  };

  /**
   * Whether a date is surely there, not `null` or `undefined`.
   */
  const isPresent = (path: ASTPath<Node>, node: Loose): boolean => {
    if (isOptional(node)) {
      return false;
    }
    if (isWrapper(node)) {
      return isPresent(path, node.expression);
    }
    if (isCall(node)) {
      return node.callee.type === "Identifier"
        ? isFactory(path, node.callee.name)
        : isMember(node.callee);
    }
    const init = node.type === "Identifier" ? initOf(path, node) : undefined;
    return init === undefined ? typedName(path, node) : isPresent(init.path, init.node);
  };

  /**
   * Whether a date is surely valid: now, or what TypeScript's types say is a valid one.
   */
  const isValid = (path: ASTPath<Node>, node: Loose): boolean => {
    if (context.typescript && typedName(path, node)) {
      return true;
    }
    if (isCall(node)) {
      const { callee, arguments: args } = node;
      if (callee.type === "Identifier") {
        return args.length === 0 && isFactory(path, callee.name);
      }
      if (!isMember(callee)) {
        return false;
      }
      const name: string = callee.property.name;
      if (callee.object.type === "Identifier" && isFactory(path, callee.object.name)) {
        return name === "utc" && args.length === 0;
      }
      return /^(startOf|endOf|utc|local|clone)$/.test(name) && isValid(path, callee.object);
    }
    const init = node.type === "Identifier" ? initOf(path, node) : undefined;
    return (
      init !== undefined && !reassigned.has(init.binding.node) && isValid(init.path, init.node)
    );
  };

  const call = (object: Loose, name: string, args: Loose[] = []): Loose =>
    j.callExpression(j.memberExpression(object, j.identifier(name)), args);

  // NOTE: Day.js's `toJSON()`: `toISOString()`, `null` when invalid. `toISOString()` of yugajs is
  // "Invalid Date" then, and `or(null)` keeps the date read once.
  const jsonOf = (path: ASTPath<Node>, date: Loose): Loose => {
    change();
    return isValid(path, date)
      ? call(date, "toISOString")
      : j.logicalExpression(
          "??",
          j.optionalCallExpression(
            j.optionalMemberExpression(
              call(date, "or", [j.nullLiteral()]),
              j.identifier("toISOString"),
              false,
              true
            ),
            [],
            false
          ),
          j.nullLiteral()
        );
  };

  const utcText = (line: number, date: Loose): Loose => {
    change();
    context.zoneNames(line);
    return call(date, "toUTCString");
  };

  root
    .find(j.Node)
    .filter((path) => isCall(path.node))
    .forEach((path) => {
      const node = path.node as Loose;
      const { callee, arguments: args } = node;

      if (callee.type === "Identifier" && callee.name === "String" && args.length === 1) {
        const [date] = args;
        if (isDate(path, date)) {
          if (isPresent(path, date)) {
            path.replace(utcText(lineOf(node), date));
          } else {
            flag(path, "date-text", `${text}: call toUTCString() here.`);
          }
        }
        return;
      }
      if (!isMember(callee)) {
        return;
      }
      const { object, property } = callee;
      const name: string = property.name;

      if (object.type === "Identifier" && object.name === "JSON" && name === "stringify") {
        stringified(path, args);
        return;
      }
      if (name !== "toJSON" && name !== "toString" && name !== "toLocaleString") {
        return;
      }
      const date = isDate(path, object);
      // NOTE: Day.js has no `toLocaleString`, a date's is its `toString()`. The arguments are
      // ignored, one that runs code is left.
      if (name === "toLocaleString") {
        if (!date) {
          return;
        }
        if (!args.every((arg: Loose) => /Literal$|^Identifier$|^Object/.test(arg.type))) {
          flag(
            path,
            "date-text",
            "Day.js ignores the arguments of toLocaleString() and prints toString()'s text, yugajs prints in the locale."
          );
          return;
        }
        node.arguments = [];
        property.name = "toUTCString";
        context.zoneNames(lineOf(node));
        change();
        return;
      }
      if (args.length > 0) {
        return;
      }
      if (name === "toString") {
        if (date) {
          property.name = "toUTCString";
          context.zoneNames(lineOf(node));
          change();
        } else if (
          context.rooted(path, object) &&
          !isDuration(path, object) &&
          isCall(object) &&
          !others.has(object.callee.property?.name)
        ) {
          flag(path, "to-string", `${text}: if this is a date, call toUTCString().`);
        }
        return;
      }
      if (!date) {
        return;
      }
      if (isOptional(node)) {
        flag(path, "to-json", `${json}: write toISOString() here, for a valid date.`);
      } else {
        path.replace(jsonOf(path, object));
      }
    });

  /**
   * The dates written in the argument of `JSON.stringify` itself.
   */
  function stringified(path: ASTPath<Node>, args: Loose[]): void {
    const [value, replacer] = args;
    // NOTE: A replacer reads the date itself (`this[key]`).
    const read = replacer !== undefined && /Function|^Identifier$/.test(replacer.type);
    const visit = (node: Loose): Loose => {
      if (node.type === "ObjectExpression") {
        for (const property of node.properties) {
          if (property.type === "ObjectProperty" || property.type === "Property") {
            const next = visit(property.value);
            if (next !== property.value) {
              property.value = next;
              property.shorthand = false;
              if (property.extra) property.extra.shorthand = false;
            }
          }
        }
      } else if (node.type === "ArrayExpression") {
        // NOTE: In place, a new list would lose the calls inside it that are still to be visited.
        node.elements.forEach((element: Loose, index: number) => {
          if (element) replace(node.elements, index, visit(element));
        });
      } else if (node.type === "ConditionalExpression") {
        replace(node, "consequent", visit(node.consequent));
        replace(node, "alternate", visit(node.alternate));
      } else if (isDate(path, node)) {
        if (!read && isPresent(path, node)) {
          return jsonOf(path, node);
        }
        flag(path, "to-json", `${json}: write toISOString() for the date here.`);
      }
      return node;
    };
    if (value !== undefined) {
      replace(args, 0, visit(value));
    }
  }

  root.find(j.TemplateLiteral).forEach((path) => {
    // NOTE: A tag is handed the date itself.
    if (path.parent.node.type === "TaggedTemplateExpression") {
      return;
    }
    const node = path.node as Loose;
    node.expressions.forEach((date: Loose, index: number) => {
      if (!isDate(path, date)) {
        return;
      }
      if (isPresent(path, date)) {
        node.expressions[index] = utcText(lineOf(node), date);
      } else {
        flag(path, "date-text", `${text}: call toUTCString() here.`);
      }
    });
  });
};
