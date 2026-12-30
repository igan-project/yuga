import type { ASTPath, JSCodeshift, Node } from "jscodeshift";
import { isOptional, others, type Possible, type Values } from "./values.ts";

/**
 * The fields of a parser's node that are read here.
 */
// oxlint-disable-next-line typescript/no-explicit-any -- the nodes of two parsers
type Loose = any;

export interface TextContext {
  j: JSCodeshift;
  root: ReturnType<JSCodeshift>;
  values: Values;
  typescript: boolean;
  isFactory: (path: ASTPath<Node>, name: string) => boolean;
  /**
   * Whether `node` is a chain that starts at the factory.
   */
  rooted: (path: ASTPath<Node>, node: Loose) => boolean;
  flag: (path: ASTPath<Node>, code: string, message: string) => void;
  zoneNames: (line: number) => void;
  change: () => void;
  /**
   * A value written as text or JSON that may be a date the file doesn't show.
   */
  untold: (path: ASTPath<Node>) => void;
}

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
/**
 * Whether a value is a date in every case.
 */
const onlyDate = (value: Possible): boolean => value.date && !value.other;
/**
 * Whether it is a date that is surely there.
 */
const surely = (value: Possible): boolean => onlyDate(value) && !value.nullish;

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
  const { j, root, values, isFactory, flag, change, untold } = context;

  /**
   * Notes a value that nothing shows to be a date, or not to be one.
   */
  const look = (path: ASTPath<Node>, node: Loose): void => {
    const value = values.possible(path, node);
    if (!value.date && (value.unsure || values.elements(path, node)?.date)) {
      untold(path);
    }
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
    const init = values.only(path, node.name);
    return init !== undefined && isDuration(init.path, init.node, seen.add(node));
  };

  /**
   * Whether a date is surely valid: now, or what TypeScript's types say is a valid one.
   */
  const isValid = (path: ASTPath<Node>, node: Loose, seen = new Set<object>()): boolean => {
    if (node.type === "Identifier") {
      if (context.typescript && values.typed(path, node.name)) {
        return true;
      }
      const init = values.only(path, node.name);
      return (
        init !== undefined && !seen.has(init.node) && isValid(init.path, init.node, seen.add(node))
      );
    }
    if (node.type === "ConditionalExpression") {
      return isValid(path, node.consequent, seen) && isValid(path, node.alternate, seen);
    }
    if (!isCall(node)) {
      return false;
    }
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
    return /^(startOf|endOf|utc|local|clone)$/.test(name) && isValid(path, callee.object, seen);
  };

  const call = (object: Loose, name: string, args: Loose[] = []): Loose => {
    // NOTE: The printer adds no parentheses around a cast: `x as Dayjs.toUTCString()`.
    const cast = /^(TSAsExpression|TSSatisfiesExpression|TSTypeAssertion)$/.test(object.type);
    return j.callExpression(
      j.memberExpression(cast ? j.parenthesizedExpression(object) : object, j.identifier(name)),
      args
    );
  };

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
        const value = values.possible(path, date);
        if (surely(value)) {
          path.replace(utcText(lineOf(node), date));
        } else if (value.date) {
          flag(path, "date-text", `${text}: call toUTCString() here.`);
        } else {
          look(path, date);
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
      const value = values.possible(path, object);
      const date = onlyDate(value);
      // NOTE: A date in some cases only: what to call depends on which it is.
      const mixed = value.date && value.other;
      // NOTE: Day.js has no `toLocaleString`, a date's is its `toString()`. The arguments are
      // ignored, one that runs code is left.
      if (name === "toLocaleString") {
        if (mixed) {
          flag(path, "date-text", `${text}: if this is a date, call toUTCString().`);
        }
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
          mixed ||
          (context.rooted(path, object) &&
            !isDuration(path, object) &&
            isCall(object) &&
            !others.has(object.callee.property?.name))
        ) {
          flag(path, "to-string", `${text}: if this is a date, call toUTCString().`);
        } else if (!isDuration(path, object)) {
          look(path, object);
        }
        return;
      }
      if (mixed) {
        flag(path, "to-json", `${json}: if this is a date, write toISOString().`);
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
          if (property.type === "SpreadElement") {
            visit(property);
          } else if (property.type === "ObjectProperty" || property.type === "Property") {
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
      } else if (node.type === "SpreadElement") {
        if (values.elements(path, node.argument)?.date) {
          flag(path, "to-json", `${json}: write toISOString() for the date here.`);
        } else {
          look(path, node.argument);
        }
      } else {
        const found = values.possible(path, node);
        if (!read && surely(found)) {
          return jsonOf(path, node);
        }
        if (found.date || values.elements(path, node)?.date) {
          flag(path, "to-json", `${json}: write toISOString() for the date here.`);
        } else if (found.unsure) {
          untold(path);
        }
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
      const value = values.possible(path, date);
      if (surely(value)) {
        node.expressions[index] = utcText(lineOf(node), date);
      } else if (value.date) {
        flag(path, "date-text", `${text}: call toUTCString() here.`);
      } else {
        look(path, date);
      }
    });
  });
};
