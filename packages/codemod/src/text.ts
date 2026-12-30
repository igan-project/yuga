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
  /**
   * Whether `node` is a chain of a yuga the file imported from yugajs before the run.
   */
  isYugajs: (node: Loose) => boolean;
  flag: (path: ASTPath<Node>, code: string, message: string) => void;
  zoneNames: (line: number) => void;
  /**
   * No module is written: yuga has no `toUTCString()`.
   */
  bare: boolean;
  change: () => void;
  /**
   * A value written as text or JSON that may be a date the file doesn't show, or a date that goes
   * where it may be.
   */
  untold: (path: ASTPath<Node>) => void;
}

const json =
  "Day.js writes a date in JSON as toISOString() (null when invalid), yugajs as its local time with the zone";
const asText = "a date as text is Day.js's toUTCString(), yugajs's is its local time with the zone";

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

const isAccess = (node: Loose): boolean =>
  node?.type === "MemberExpression" || node?.type === "OptionalMemberExpression";
/**
 * Whether `node` is a text for sure: a literal, or a `concat()` of one.
 */
const isText = (node: Loose): boolean =>
  node.type === "TemplateLiteral" ||
  node.type === "StringLiteral" ||
  (node.type === "Literal" && typeof node.value === "string") ||
  (isCall(node) && isMember(node.callee) && node.callee.property.name === "concat"
    ? isText(node.callee.object)
    : false);

// NOTE: What reads a date it is handed as a number, or not at all, and React's own hooks.
const builtins = /^(String|Number|Boolean|isNaN|isFinite|Date)$/;
const hooks = /^use(State|Ref|Memo|Callback|Effect|LayoutEffect)$/;
const namespaces = /^(JSON|console|Math|Number|Date)$/;
// NOTE: A date's own comparisons, on a value without a type too.
const comparisons = /^(isBefore|isAfter|isSame|isSameOrBefore|isSameOrAfter|isBetween|diff)$/;
// NOTE: What puts into or looks in a list whose dates are followed.
const listMethods = /^(push|unshift|splice|fill|includes|indexOf|lastIndexOf|reduce|reduceRight)$/;
// NOTE: The properties of the DOM that hold text.
const textProperties = /^(textContent|innerText|innerHTML|outerHTML)$/;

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
  const text = context.bare
    ? `${asText}: toUTCString() needs the zoneNames addon (yuga.with(zoneNames), from "yugajs/addons")`
    : asText;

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
        if (!context.bare && surely(value)) {
          path.replace(utcText(lineOf(node), date));
        } else if (value.date) {
          flag(path, "date-text", `${text}: call toUTCString() here.`);
        } else if (dated(path, date)) {
          untold(path);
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
      if (name === "join" && dated(path, object)) {
        untold(path);
        return;
      }
      if (name === "concat" && isText(object)) {
        args.forEach((each: Loose, index: number) => written(path, args, index, each));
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
          if (args.length === 0) {
            look(path, object);
          }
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
        if (context.bare) {
          flag(path, "date-text", `${text}: call toUTCString() here.`);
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
        if (date && context.bare) {
          flag(path, "to-string", `${text}: call toUTCString() here.`);
        } else if (date) {
          property.name = "toUTCString";
          context.zoneNames(lineOf(node));
          change();
        } else if (
          mixed ||
          (context.rooted(path, object) &&
            !context.isYugajs(object) &&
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
        if (!isDuration(path, object)) {
          look(path, object);
        }
        return;
      }
      if (isOptional(node)) {
        flag(path, "to-json", `${json}: write toISOString() here, for a valid date.`);
      } else {
        path.replace(jsonOf(path, object));
      }
    });

  /**
   * Rewrites what `holder[key]` writes as text, as in a template literal.
   */
  function written(path: ASTPath<Node>, holder: Loose, key: string | number, node: Loose): void {
    const value = values.possible(path, node);
    if (!context.bare && surely(value)) {
      holder[key] = utcText(lineOf(node), node);
    } else if (value.date) {
      flag(path, "date-text", `${text}: call toUTCString() here.`);
    } else if (dated(path, node)) {
      untold(path);
    } else {
      look(path, node);
    }
  }

  /**
   * Whether `node` is, or holds, a date the file shows.
   */
  function dated(path: ASTPath<Node>, node: Loose): boolean {
    switch (node?.type) {
      case undefined:
        return false;
      case "SpreadElement":
        return dated(path, node.argument);
      case "ObjectExpression":
        return node.properties.some((each: Loose) =>
          dated(path, each.type === "SpreadElement" ? each.argument : each.value)
        );
      case "ArrayExpression":
        return node.elements.some((each: Loose) => dated(path, each));
      case "ConditionalExpression":
        return dated(path, node.consequent) || dated(path, node.alternate);
      case "LogicalExpression":
        return dated(path, node.right) || (node.operator !== "&&" && dated(path, node.left));
      default:
        return (
          values.possible(path, node).date ||
          Boolean(values.elements(path, node)?.date) ||
          values.holds(path, node)
        );
    }
  }

  /**
   * Whether what is called is known to make no text of the date it gets as argument `at`, or is
   * followed there.
   */
  const known = (path: ASTPath<Node>, callee: Loose, at: number): boolean => {
    if (callee.type === "Identifier") {
      const { name } = callee;
      return (
        isFactory(path, name) ||
        builtins.test(name) ||
        hooks.test(name) ||
        values.follows(path, name, at)
      );
    }
    if (!isMember(callee)) {
      return false;
    }
    const { object, property } = callee;
    const name: string = property.name;
    const owner: string = object.type === "Identifier" ? object.name : "";
    return (
      namespaces.test(owner) ||
      (owner === "Array" && /^(from|isArray)$/.test(name)) ||
      (owner === "React" && hooks.test(name)) ||
      (owner !== "" && isFactory(path, owner)) ||
      context.rooted(path, object) ||
      comparisons.test(name) ||
      values.possible(path, object).date ||
      (listMethods.test(name) && Boolean(values.elements(path, object)?.date))
    );
  };

  /**
   * Names the file for a date that goes where it may be written as text or JSON: to a function that
   * isn't known, a JSX attribute or a property. Where the target surely writes text, it is
   * rewritten.
   */
  const handed = (): void => {
    root
      .find(j.Node)
      .filter((path) => isCall(path.node) || path.node.type === "NewExpression")
      .forEach((path) => {
        const { callee, arguments: args } = path.node as Loose;
        args.forEach((each: Loose, index: number) => {
          // NOTE: `"".concat(d)` is rewritten or flagged already.
          const concat = isMember(callee) && callee.property.name === "concat";
          if (!(concat && isText(callee.object)) && !known(path, callee, index)) {
            if (dated(path, each)) {
              untold(path);
            }
          }
        });
      });

    root.find(j.AssignmentExpression).forEach((path) => {
      const node = path.node as Loose;
      const { left, right, operator } = node;
      // NOTE: `+=` adds a date's number, as in Day.js.
      if (!/^(=|\?\?=|\|\|=)$/.test(operator) || !isAccess(left) || !dated(path, right)) {
        return;
      }
      const owner = left.object;
      const name: string = left.computed ? "" : left.property.name;
      const followed =
        values.holds(path, left) ||
        (name === "current" && values.ref(path, owner.name)) ||
        (left.computed && Boolean(values.elements(path, owner)?.date));
      // NOTE: An export is handed on as `export const` is.
      const exported = /^(module|exports)$/.test(owner.name ?? owner.object?.name ?? "");
      if (followed || exported) {
        return;
      }
      if (operator === "=" && textProperties.test(name)) {
        written(path, node, "right", right);
      } else {
        untold(path);
      }
    });

    root.find(j.JSXAttribute).forEach((path) => {
      const node = path.node as Loose;
      const { name, value } = node;
      // NOTE: React reads `key` and `ref` itself.
      if (value?.type !== "JSXExpressionContainer" || /^(key|ref)$/.test(name.name)) {
        return;
      }
      if (!dated(path, value.expression)) {
        return;
      }
      const element: Loose = path.parent.node.name;
      // NOTE: The attribute of `<time>`, a component's prop of the name may be anything.
      const time = name.name === "dateTime" && /^[a-z]/.test(element.name ?? "");
      if (time && values.possible(path, value.expression).date) {
        flag(
          path,
          "date-text",
          "what Day.js wrote here depends on React's version, the date's milliseconds or its toUTCString(): write the one you want."
        );
      } else {
        untold(path);
      }
    });
  };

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
      if (!context.bare && surely(value)) {
        node.expressions[index] = utcText(lineOf(node), date);
      } else if (value.date) {
        flag(path, "date-text", `${text}: call toUTCString() here.`);
      } else {
        look(path, date);
      }
    });
  });

  // NOTE: Last, what was rewritten above is text by now.
  handed();
};
