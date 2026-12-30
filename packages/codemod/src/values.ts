import type { ASTPath, JSCodeshift, Node } from "jscodeshift";
import type { Annotated } from "./dates.ts";

// NOTE: A structural view of the nodes, the builders check the real ones.
// oxlint-disable-next-line typescript/no-explicit-any
type Loose = any;

/**
 * What a value can be: a Day.js date, something else, `null` or `undefined`.
 */
export interface Possible {
  date: boolean;
  other: boolean;
  nullish: boolean;
}

// NOTE: A value being read already (`d = d.add(1, "day")`) adds nothing.
const none: Possible = { date: false, other: false, nullish: false };
const date: Possible = { date: true, other: false, nullish: false };
const unknown: Possible = { date: false, other: true, nullish: true };
const scalar: Possible = { date: false, other: true, nullish: false };
const missing: Possible = { date: false, other: false, nullish: true };

const union = (all: Possible[]): Possible => ({
  date: all.some((each) => each.date),
  other: all.some((each) => each.other),
  nullish: all.some((each) => each.nullish),
});

// NOTE: What gives a date, of the factory and of a date. The setters only with an argument.
const creators = new Set(["utc", "tz", "unix", "max", "min"]);
const movers = new Set(
  "add subtract startOf endOf set clone utc local tz nextBusinessDay prevBusinessDay previousBusinessDay businessDaysAdd businessDaysSubtract".split(
    " "
  )
);
const setters = new Set(
  "utcOffset locale year month date day hour minute second millisecond week weekday isoWeek isoWeekday dayOfYear quarter weekYear isoWeekYear".split(
    " "
  )
);
// NOTE: What gives no date: its text is left alone.
export const others: ReadonlySet<string> = new Set(
  "format get diff valueOf unix toISOString toJSON toString toUTCString toLocaleString toDate toObject toArray from to fromNow toNow calendar humanize offsetName daysInMonth".split(
    " "
  )
);

// NOTE: The array's methods that give an element, a list of the same elements, and those whose
// callback is handed the elements, by the parameters that are one.
const picks = new Set("at find findLast pop shift".split(" "));
const keeps = new Set("filter slice sort reverse toSorted toReversed".split(" "));
const callbacks: Readonly<Record<string, readonly number[]>> = {
  map: [0],
  flatMap: [0],
  forEach: [0],
  filter: [0],
  find: [0],
  findLast: [0],
  findIndex: [0],
  findLastIndex: [0],
  some: [0],
  every: [0],
  reduce: [1],
  reduceRight: [1],
  sort: [0, 1],
  toSorted: [0, 1],
};

const isMember = (node: Loose): boolean =>
  node?.type === "MemberExpression" || node?.type === "OptionalMemberExpression";
export const isOptional = (node: Loose): boolean =>
  node !== null &&
  typeof node === "object" &&
  (node.type.startsWith("Optional") ||
    node.optional === true ||
    isOptional(node.object ?? node.callee ?? node.expression ?? null));
const isFunction = (node: Loose): boolean =>
  /^(Function(Declaration|Expression)|ArrowFunctionExpression|ObjectMethod|Class(Private)?Method)$/.test(
    node.type
  );
const isBlock = (node: Loose): boolean =>
  /^(Program|BlockStatement|StaticBlock|SwitchStatement|TSModuleBlock|ForStatement|ForInStatement|ForOfStatement|CatchClause)$/.test(
    node.type
  );

interface Declaration {
  id: Loose;
  /**
   * The function the name declares.
   */
  fn?: ASTPath<Node>;
  /**
   * What each declaration and assignment of the name gives it.
   */
  sources: ((seen: Set<object>, loose: boolean) => Possible)[];
  /**
   * The same, of what is written in the file: not a parameter's own value.
   */
  written: ((seen: Set<object>, loose: boolean) => Possible)[];
  /**
   * The value of a declaration that is the only thing the name is ever given.
   */
  only?: { path: ASTPath<Node>; node: () => Loose };
}

// NOTE: The node that scopes a declaration at `path`: `var` (`hoisted`) goes up to its function.
const scopeOf = (path: ASTPath<Node>, hoisted: boolean): object => {
  let current: ASTPath<Node> = path;
  while (current.parent) {
    const node: Loose = current.node;
    if (isFunction(node) || node.type === "Program" || (!hoisted && isBlock(node))) {
      return node;
    }
    current = current.parent;
  }
  return current.node;
};

export interface ValuesContext {
  j: JSCodeshift;
  root: ReturnType<JSCodeshift>;
  annotated: Annotated;
  isFactory: (path: ASTPath<Node>, name: string) => boolean;
  /**
   * The names a destructuring takes out of the factory.
   */
  methods: ReadonlySet<string>;
}

export interface Values {
  /**
   * What `node`, read at `path`, can be. With `loose`, a method the codemod doesn't know, of a
   * date, gives a date (a plugin's).
   */
  possible: (path: ASTPath<Node>, node: Loose, loose?: boolean) => Possible;
  /**
   * What the elements of `node` can be, `undefined` when it isn't known to be a list of dates.
   */
  elements: (path: ASTPath<Node>, node: Loose) => Possible | undefined;
  /**
   * The declaration's value of the name, when nothing else is set to it.
   */
  only: (path: ASTPath<Node>, name: string) => { path: ASTPath<Node>; node: Loose } | undefined;
  /**
   * Whether the name is typed as a date.
   */
  typed: (path: ASTPath<Node>, name: string) => boolean;
}

/**
 * Follows the values of a file, over every assignment and in any order: a name is a date only when
 * all it is ever given is one.
 */
export const dateValues = ({ j, root, annotated, isFactory, methods }: ValuesContext): Values => {
  // NOTE: By the node that scopes them.
  const scopes = new Map<object, Map<string, Declaration>>();
  const returns = new Map<object, ASTPath<Node>[]>();

  const declare = (scope: object, id: Loose): Declaration => {
    const names = scopes.get(scope) ?? new Map<string, Declaration>();
    scopes.set(scope, names);
    const declaration = names.get(id.name) ?? { id, sources: [], written: [] };
    names.set(id.name, declaration);
    return declaration;
  };

  const find = (path: ASTPath<Node>, name: string): Declaration | undefined => {
    for (let current: ASTPath<Node> | null = path; current; current = current.parent) {
      const found = current.node && scopes.get(current.node)?.get(name);
      if (found) {
        return found;
      }
    }
    return undefined;
  };

  type Source = Declaration["sources"][number];

  const orDefault = (path: ASTPath<Node>, pattern: Loose, source: Source): Source =>
    pattern.type === "AssignmentPattern"
      ? (seen, loose) => union([source(seen, loose), possible(path, pattern.right, loose, seen)])
      : source;

  /**
   * The names of a pattern, each with what it gets out of `source`, or of `list`'s elements.
   */
  const bound = (
    path: ASTPath<Node>,
    pattern: Loose,
    source: Source,
    list: (() => Possible | undefined) | undefined,
    add: (id: Loose, source: Source) => void
  ): void => {
    if (!pattern) {
      return;
    }
    switch (pattern.type) {
      case "Identifier":
        add(pattern, source);
        return;
      case "AssignmentPattern":
        bound(path, pattern.left, orDefault(path, pattern, source), list, add);
        return;
      case "ArrayPattern":
        for (const element of pattern.elements) {
          bound(
            path,
            element,
            element?.type === "RestElement"
              ? () => unknown
              : () => {
                  const each = list?.();
                  return each ? { ...each, nullish: true } : unknown;
                },
            undefined,
            add
          );
        }
        return;
      case "ObjectPattern":
        for (const property of pattern.properties) {
          bound(path, property.value ?? property.argument, () => unknown, undefined, add);
        }
        return;
      case "RestElement":
        bound(path, pattern.argument, () => unknown, undefined, add);
        return;
      case "TSParameterProperty":
        bound(path, pattern.parameter, source, list, add);
        return;
      default:
    }
  };

  /**
   * The list whose elements the callback at `path` is handed as parameter `at`.
   */
  const handed = (path: ASTPath<Node>, at: number): (() => Possible | undefined) | undefined => {
    const call: Loose = path.parent?.node;
    const callee = call?.arguments?.[0] === path.node ? call.callee : undefined;
    return isMember(callee) && callbacks[callee.property.name]?.includes(at)
      ? () => elements(path.parent, callee.object)
      : undefined;
  };

  const paths = root.find(j.Node).paths() as ASTPath<Node>[];

  // Declarations first, then what is assigned to them.
  for (const path of paths) {
    const node: Loose = path.node;
    if (node.type === "VariableDeclaration") {
      const scope = scopeOf(path.parent, node.kind === "var");
      const loop: Loose = path.parent.node;
      const over = loop.left === node ? loop : undefined;
      node.declarations.forEach((declarator: Loose, index: number) => {
        const at = path.get("declarations", index) as ASTPath<Node>;
        if (declarator.id?.type === undefined) {
          return;
        }
        const list = over
          ? undefined
          : declarator.init
            ? () => elements(at, declarator.init)
            : undefined;
        const source: Source = over
          ? () => {
              const each = over.type === "ForOfStatement" && elements(path.parent, over.right);
              return each || unknown;
            }
          : declarator.id.type !== "Identifier"
            ? () => unknown
            : (seen, loose) =>
                declarator.init ? possible(at, declarator.init, loose, seen) : missing;
        bound(at, declarator.id, source, list, (id, each) => {
          const declaration = declare(scope, id);
          declaration.only =
            declaration.sources.length === 0 && id === declarator.id && declarator.init
              ? { path: at, node: () => declarator.init }
              : undefined;
          declaration.sources.push(each);
          if (declarator.init) {
            declaration.written.push(each);
          }
        });
      });
    } else if (isFunction(node)) {
      if (node.type === "FunctionDeclaration" && node.id) {
        const declaration = declare(scopeOf(path.parent, false), node.id);
        declaration.fn = path;
        declaration.sources.push(() => unknown);
      }
      node.params.forEach((param: Loose, index: number) => {
        const list = handed(path, index);
        const pattern = param.type === "TSParameterProperty" ? param.parameter : param;
        const source: Source = () => list?.() ?? unknown;
        bound(path, pattern, source, undefined, (id, each) => {
          const declaration = declare(node, id);
          declaration.sources.push(each);
          if (pattern.type === "AssignmentPattern") {
            declaration.written.push((seen, loose) => possible(path, pattern.right, loose, seen));
          }
        });
      });
    } else if (node.type === "CatchClause" && node.param) {
      bound(
        path,
        node.param,
        () => unknown,
        undefined,
        (id, each) => declare(node, id).sources.push(each)
      );
    } else if (node.type === "ClassDeclaration" && node.id) {
      declare(scopeOf(path.parent, false), node.id).sources.push(() => unknown);
    } else if (/^Import(Default|Namespace)?Specifier$/.test(node.type) && node.local) {
      declare(scopeOf(path, false), node.local).sources.push(() => unknown);
    } else if (node.type === "ReturnStatement") {
      let current: ASTPath<Node> = path.parent;
      while (current && !isFunction(current.node)) {
        current = current.parent;
      }
      if (current) {
        returns.set(current.node, [...(returns.get(current.node) ?? []), path]);
      }
    }
  }

  const assign = (path: ASTPath<Node>, target: Loose, source: Source): void => {
    bound(path, target, source, undefined, (id, each) => {
      const declaration = find(path, id.name);
      if (declaration) {
        declaration.only = undefined;
        declaration.sources.push(each);
        declaration.written.push(each);
      }
    });
  };
  for (const path of paths) {
    const node: Loose = path.node;
    if (node.type === "AssignmentExpression") {
      // NOTE: `??=`, `||=` and `&&=` keep the value or take the right one, the others make a text or
      // a number.
      const taken = /^(=|\?\?=|\|\|=|&&=)$/.test(node.operator);
      assign(path, node.left, (seen, loose) => {
        if (!taken) {
          return scalar;
        }
        return node.left.type === "Identifier" ? possible(path, node.right, loose, seen) : unknown;
      });
    } else if (node.type === "UpdateExpression") {
      assign(path, node.argument, () => scalar);
    } else if (
      /^For(Of|In)Statement$/.test(node.type) &&
      node.left.type !== "VariableDeclaration"
    ) {
      assign(path, node.left, () => {
        const each = node.type === "ForOfStatement" && elements(path, node.right);
        return each || unknown;
      });
    }
  }

  /**
   * What the function of the file declared as `name` returns, `undefined` when it isn't one that
   * can be read.
   */
  const returned = (
    path: ASTPath<Node>,
    name: string,
    awaited: boolean,
    loose: boolean,
    seen: Set<object>
  ): Possible | undefined => {
    const declaration = find(path, name);
    if (declaration === undefined) {
      return undefined;
    }
    let { fn } = declaration;
    const init = declaration.only?.node();
    if (init && /^(Arrow)?FunctionExpression$/.test(init.type)) {
      fn = declaration.only!.path.get("init") as ASTPath<Node>;
    }
    const id = declaration.id;
    if (annotated.functions.has(id)) {
      return { ...date, nullish: annotated.optional.has(id) };
    }
    const node: Loose = fn?.node;
    if (!fn || node.generator || Boolean(node.async) !== awaited) {
      return undefined;
    }
    if (seen.has(node)) {
      cycles++;
      return undefined;
    }
    const inner = new Set(seen).add(node);
    if (node.body.type !== "BlockStatement") {
      return possible(fn.get("body") as ASTPath<Node>, node.body, loose, inner);
    }
    const all = (returns.get(node) ?? []).map((statement: Loose) =>
      statement.node.argument ? possible(statement, statement.node.argument, loose, inner) : missing
    );
    if (all.length === 0) {
      return undefined;
    }
    // NOTE: A body that doesn't end in one can also end without a value.
    const ends = /^(Return|Throw)Statement$/.test(node.body.body.at(-1)?.type ?? "");
    return union(ends ? all : [...all, missing]);
  };

  const elements = (
    path: ASTPath<Node>,
    node: Loose,
    seen = new Set<object>()
  ): Possible | undefined => {
    const nullable = annotated.lists.get(node);
    if (nullable !== undefined) {
      return { ...date, nullish: nullable };
    }
    if (node.type === "ArrayExpression") {
      const all = node.elements.map((each: Loose) =>
        each && each.type !== "SpreadElement" ? possible(path, each, false, seen) : unknown
      );
      const found = union(all);
      return found.date ? found : undefined;
    }
    if (node.type === "TSNonNullExpression" || node.type === "ParenthesizedExpression") {
      return elements(path, node.expression, seen);
    }
    if (node.type === "CallExpression" || node.type === "OptionalCallExpression") {
      return isMember(node.callee) && keeps.has(node.callee.property.name)
        ? elements(path, node.callee.object, seen)
        : undefined;
    }
    if (node.type !== "Identifier") {
      return undefined;
    }
    const declaration = find(path, node.name);
    if (declaration === undefined || seen.has(declaration)) {
      return undefined;
    }
    const held = annotated.lists.get(declaration.id);
    if (held !== undefined) {
      return { ...date, nullish: held };
    }
    // NOTE: An array literal can be filled later, a copy of a typed list can't hold anything else.
    const init = declaration.only?.node();
    return init && init.type !== "ArrayExpression"
      ? elements(declaration.only!.path, init, new Set(seen).add(declaration))
      : undefined;
  };

  // NOTE: A name is read once, unless its answer hangs on the names read before it (a cycle).
  const read = [new Map<Declaration, Possible>(), new Map<Declaration, Possible>()] as const;
  let cycles = 0;

  const named = (
    path: ASTPath<Node>,
    name: string,
    loose: boolean,
    seen: Set<object>
  ): Possible => {
    const declaration = find(path, name);
    if (declaration === undefined) {
      return name === "undefined" ? missing : unknown;
    }
    if (seen.has(declaration)) {
      cycles++;
      return none;
    }
    const cache = read[loose ? 1 : 0];
    const known = cache.get(declaration);
    if (known) {
      return known;
    }
    const before = cycles;
    const value = follow(declaration, loose, seen);
    if (cycles === before) {
      cache.set(declaration, value);
    }
    return value;
  };

  const follow = (declaration: Declaration, loose: boolean, seen: Set<object>): Possible => {
    const inner = new Set(seen).add(declaration);
    const { id } = declaration;
    const nullish = (): boolean =>
      Boolean(id.optional) ||
      annotated.optional.has(id) ||
      declaration.written.some((source) => source(inner, loose).nullish);
    if (annotated.values.has(id)) {
      // NOTE: The type is trusted for what can't be read, not for a text or a number in plain sight.
      const other = declaration.written.some((source) => {
        const value = source(inner, loose);
        return value.other && !value.nullish;
      });
      return { date: true, other, nullish: nullish() };
    }
    if (annotated.mixed.has(id)) {
      return { date: true, other: true, nullish: nullish() };
    }
    return union(declaration.sources.map((source) => source(inner, loose)));
  };

  const possible = (
    path: ASTPath<Node>,
    node: Loose,
    loose = false,
    seen = new Set<object>()
  ): Possible => {
    const of = (next: Loose): Possible => possible(path, next, loose, seen);
    const cast = annotated.values.has(node);
    switch (node.type) {
      case "TSNonNullExpression":
      case "ParenthesizedExpression":
      case "TSAsExpression":
      case "TSSatisfiesExpression":
      case "TSTypeAssertion": {
        const inner = of(node.expression);
        // NOTE: A cast is trusted as an annotation is, unless what is cast may visibly be missing.
        return cast ? { ...date, nullish: inner.date && inner.nullish } : inner;
      }
      case "Identifier":
        return named(path, node.name, loose, seen);
      case "NullLiteral":
        return missing;
      case "ConditionalExpression":
        return union([of(node.consequent), of(node.alternate)]);
      case "LogicalExpression": {
        const left = of(node.left);
        const right = of(node.right);
        if (node.operator !== "&&") {
          return { ...union([left, right]), nullish: right.nullish };
        }
        // NOTE: A date is truthy, anything else may be the value.
        return left.other
          ? { date: right.date, other: true, nullish: left.nullish || right.nullish }
          : { ...right, nullish: left.nullish || right.nullish };
      }
      case "SequenceExpression":
        return of(node.expressions.at(-1));
      case "AssignmentExpression":
        return node.operator === "=" ? of(node.right) : unknown;
      case "AwaitExpression": {
        const { argument } = node;
        const result =
          argument.type === "CallExpression" && argument.callee.type === "Identifier"
            ? returned(path, argument.callee.name, true, loose, seen)
            : undefined;
        return result ?? of(argument);
      }
      case "MemberExpression":
      case "OptionalMemberExpression": {
        if (cast) {
          return { ...date, nullish: true };
        }
        if (annotated.mixed.has(node)) {
          return { date: true, other: true, nullish: true };
        }
        const each = node.computed ? elements(path, node.object) : undefined;
        return each ? { ...each, nullish: true } : unknown;
      }
      case "CallExpression":
      case "OptionalCallExpression":
        return called(path, node, loose, seen);
      default:
        return /Literal$|^(BinaryExpression|UnaryExpression|UpdateExpression|ObjectExpression|ArrayExpression)$/.test(
          node.type
        )
          ? scalar
          : unknown;
    }
  };

  const called = (
    path: ASTPath<Node>,
    node: Loose,
    loose: boolean,
    seen: Set<object>
  ): Possible => {
    const { callee } = node;
    if (callee.type === "Identifier") {
      if (isFactory(path, callee.name)) {
        return date;
      }
      // NOTE: A name taken out of the factory: what it makes isn't read.
      if (methods.has(callee.name)) {
        return { date: true, other: !loose, nullish: false };
      }
      return returned(path, callee.name, false, loose, seen) ?? unknown;
    }
    if (!isMember(callee) || callee.computed) {
      return unknown;
    }
    const name: string = callee.property.name;
    if (callee.object.type === "Identifier" && isFactory(path, callee.object.name)) {
      return creators.has(name) ? date : unknown;
    }
    if (picks.has(name)) {
      const each = elements(path, callee.object);
      if (each) {
        return { ...each, nullish: true };
      }
    }
    const receiver = possible(path, callee.object, loose, seen);
    const moves = movers.has(name) || (setters.has(name) && node.arguments.length > 0);
    if (others.has(name) || setters.has(name) || /^is[A-Z]/.test(name)) {
      if (!moves) {
        return scalar;
      }
    }
    // NOTE: `d = d.add(1, "day")` adds nothing to what `d` is, a method that isn't known does.
    if (!receiver.date && !receiver.other) {
      return moves || loose ? receiver : scalar;
    }
    return {
      date: receiver.date,
      other: receiver.other || (!moves && !loose),
      nullish: isOptional(node) && receiver.nullish,
    };
  };

  return {
    possible,
    elements,
    only: (path, name) => {
      const only = find(path, name)?.only;
      return only && { path: only.path, node: only.node() };
    },
    typed: (path, name) => {
      const declaration = find(path, name);
      return declaration !== undefined && annotated.values.has(declaration.id);
    },
  };
};
