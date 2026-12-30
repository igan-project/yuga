import type { ASTPath, JSCodeshift, Node } from "jscodeshift";
import { hasDate, type Annotated, type Shape } from "./dates.ts";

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
  /**
   * Whether what it is can't be told: it may be a date the file doesn't show.
   */
  unsure?: boolean;
}

// NOTE: A value being read already (`d = d.add(1, "day")`) adds nothing.
const none: Possible = { date: false, other: false, nullish: false };
const date: Possible = { date: true, other: false, nullish: false };
const unknown: Possible = { date: false, other: true, nullish: true, unsure: true };
// NOTE: An object or a list: what is in it is written with it.
const holder: Possible = { date: false, other: true, nullish: false, unsure: true };
const scalar: Possible = { date: false, other: true, nullish: false };
const missing: Possible = { date: false, other: false, nullish: true };

const union = (all: Possible[]): Possible => ({
  date: all.some((each) => each.date),
  other: all.some((each) => each.other),
  nullish: all.some((each) => each.nullish),
  unsure: all.some((each) => each.unsure),
});

// NOTE: What gives a date, of the factory and of a date. The setters only with an argument.
const creators = new Set(["utc", "tz", "unix"]);
// NOTE: Day.js's `max` and `min` give `null` or `undefined` when there is no date to pick from.
const extremes = new Set(["max", "min"]);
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

// NOTE: What gives a text or a number, of anything, and the functions that do.
const textual = new Set(
  "toFixed toPrecision toUpperCase toLowerCase trim padStart padEnd charAt substring replace replaceAll".split(
    " "
  )
);
const primitives = new Set(
  "Math String Number Boolean parseInt parseFloat encodeURIComponent".split(" ")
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

// NOTE: The array's methods that only read it, and those that do when their callback isn't handed
// the list.
const reading = new Set(
  "at slice includes indexOf lastIndexOf join entries keys values concat".split(" ")
);
const iterating = new Set(
  "map flatMap filter forEach find findLast findIndex findLastIndex some every reduce reduceRight".split(
    " "
  )
);

/**
 * Whether the member at `path` is written, or called by a computed name.
 */
const changes = (path: ASTPath<Node>): boolean => {
  let current = path;
  while (
    /^(TS\w+Expression|TSTypeAssertion|ParenthesizedExpression)$/.test(current.parent.node.type)
  ) {
    current = current.parent;
  }
  const { node } = current;
  const parent: Loose = current.parent.node;
  return (
    (/^(AssignmentExpression|AssignmentPattern|ForOfStatement|ForInStatement)$/.test(parent.type) &&
      parent.left === node) ||
    /^(UpdateExpression|ArrayPattern|RestElement)$/.test(parent.type) ||
    (parent.type === "UnaryExpression" && parent.operator === "delete") ||
    current.parent.parent?.node.type === "ObjectPattern" ||
    (/^(Optional)?CallExpression$/.test(parent.type) && parent.callee === node)
  );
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
/**
 * The name of React's hook a call is, `React.useState` too.
 */
const hookOf = (node: Loose): string | undefined => {
  if (node?.type !== "CallExpression") {
    return undefined;
  }
  const { callee } = node;
  const name: string | undefined =
    callee.type === "Identifier" ? callee.name : callee.property?.name;
  return /^use(State|Ref|Memo)$/.test(name ?? "") ? name : undefined;
};
const surely = (value: Possible): boolean => value.date && !value.other;
/**
 * What a date has that is a number or a text the codemod doesn't change.
 */
const PLAIN_MEMBER =
  /^(valueOf|unix|diff|getTime|format|year|month|date|day|hour|minute|second|millisecond|daysInMonth|length)$/;
/**
 * Whether what a `reduce` with `callback` and `start` gives is surely a number, a text or a boolean
 * that no date's text went into.
 */
const isPrimitive = (callback: Loose, start: Loose): boolean => {
  // NOTE: `+` writes a date's text (`text + date`), so both of its sides have to be known.
  const addend = (node: Loose): boolean =>
    plain(node) ||
    (node?.type === "Identifier" &&
      node.name === callback.params[0]?.name &&
      Boolean(start) &&
      plain(start)) ||
    PLAIN_MEMBER.test((node?.callee ?? node)?.property?.name ?? "");
  const plain = (node: Loose): boolean =>
    /^((String|Numeric|Boolean|Template)Literal|UnaryExpression|UpdateExpression)$/.test(
      node?.type ?? ""
    ) ||
    (node?.type === "Literal" && node.value !== null) ||
    (node?.type === "BinaryExpression" &&
      node.operator !== "|>" &&
      (node.operator !== "+" || (addend(node.left) && addend(node.right)))) ||
    (node?.type === "ConditionalExpression" && plain(node.consequent) && plain(node.alternate));
  if (!isInline(callback)) {
    return false;
  }
  const { body } = callback;
  if (body.type !== "BlockStatement") {
    return !callback.async && plain(body);
  }
  const [last] = body.body.slice(-1);
  return (
    !callback.async &&
    !callback.generator &&
    body.body.length === 1 &&
    last?.type === "ReturnStatement" &&
    plain(last.argument)
  );
};

const isInline = (node: Loose): boolean => /^(Arrow)?FunctionExpression$/.test(node?.type ?? "");
const isBlock = (node: Loose): boolean =>
  /^(Program|BlockStatement|StaticBlock|SwitchStatement|TSModuleBlock|ForStatement|ForInStatement|ForOfStatement|CatchClause)$/.test(
    node.type
  );

type Source = (seen: Set<object>, loose: boolean) => Possible;

interface Declaration {
  id: Loose;
  /**
   * The function the name declares.
   */
  fn?: ASTPath<Node>;
  /**
   * What each declaration and assignment of the name gives it.
   */
  sources: Source[];
  /**
   * The same, of what is written in the file: not a parameter's own value.
   */
  written: Source[];
  /**
   * The value of a declaration that is the only thing the name is ever given.
   */
  only?: { path: ASTPath<Node>; node: () => Loose };
  /**
   * What a type says of the name: its own annotation, or what it takes out of a typed value.
   */
  type?: (seen: Set<object>) => Shape | undefined;
  /**
   * What is put into the list the name holds, beside what it is given.
   */
  puts?: Source[];
  /**
   * Of a `var`, seen in the whole function: the block it is written in and where it ends there.
   */
  hoisted?: { block: object; end: number };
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

const elementOf = (shape: Shape | undefined): Shape | undefined =>
  shape?.element && { ...shape.element, nullish: true };

/**
 * Whether the setter named at `path` is only called, or listed as a dependency, there.
 */
const contained = (path: ASTPath<Node>): boolean => {
  const parent: Loose = path.parent.node;
  if (parent.type === "CallExpression") {
    return parent.callee === path.node;
  }
  if (parent.type === "ArrayPattern") {
    return true;
  }
  const call: Loose = path.parent.parent?.node;
  return (
    parent.type === "ArrayExpression" &&
    call?.type === "CallExpression" &&
    /^use[A-Z]/.test(call.callee.name ?? call.callee.property?.name ?? "") &&
    call.arguments.at(-1) === parent
  );
};

const of = (shape: Shape): Possible => ({
  date: shape.date,
  other: shape.other,
  nullish: shape.nullish,
  unsure: !shape.date && Boolean(shape.element ?? shape.properties),
});

export interface ValuesContext {
  j: JSCodeshift;
  root: ReturnType<JSCodeshift>;
  annotated: Annotated;
  isFactory: (path: ASTPath<Node>, name: string) => boolean;
  /**
   * Whether `node` is a chain of a yuga the file imported from yugajs: what it makes keeps yugajs's
   * text, JSON and fields.
   */
  isYugajs: (node: Loose) => boolean;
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
  /**
   * Whether a type says that `node` holds a date.
   */
  holds: (path: ASTPath<Node>, node: Loose) => boolean;
  /**
   * Whether the call of `name` hands its argument `at` to what is followed: React's state by its
   * setter, a function of the file by a parameter typed with a date, a name taken out of the
   * factory.
   */
  follows: (path: ASTPath<Node>, name: string, at: number) => boolean;
  /**
   * Whether the name is a React ref, its `current` is followed.
   */
  ref: (path: ASTPath<Node>, name: string) => boolean;
}

/**
 * Follows the values of a file, over every assignment and in any order: a name is a date only when
 * all it is ever given is one.
 */
export const dateValues = (context: ValuesContext): Values => {
  const { j, root, annotated, isFactory, isYugajs, methods } = context;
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

  // NOTE: A default is read where its pattern is.
  let defaults: ASTPath<Node>;
  const orDefault = (pattern: Loose, source: Source): Source => {
    const path = defaults;
    return (seen, loose) =>
      union([source(seen, loose), possible(path, pattern.right, loose, seen)]);
  };

  type Typed = NonNullable<Declaration["type"]>;

  /**
   * The names of a pattern, each with what a type says it takes out of `from`.
   */
  const typePattern = (scope: object, pattern: Loose, from: Typed): void => {
    if (!pattern) {
      return;
    }
    const type: Typed = annotated.shapes.has(pattern) ? () => annotated.shapes.get(pattern) : from;
    switch (pattern.type) {
      case "Identifier":
        declare(scope, pattern).type = type;
        return;
      case "AssignmentPattern":
        // NOTE: The default replaces `undefined`, not `null`.
        typePattern(scope, pattern.left, (seen) => {
          const shape = type(seen);
          return shape && { ...shape, nullish: Boolean(shape.null) };
        });
        return;
      case "ObjectPattern":
        for (const property of pattern.properties) {
          const key = property.computed ? undefined : (property.key?.name ?? property.key?.value);
          if (key !== undefined) {
            typePattern(scope, property.value, (seen) => type(seen)?.properties?.[key]);
          }
        }
        return;
      case "ArrayPattern":
        for (const element of pattern.elements) {
          typePattern(scope, element, (seen) => elementOf(type(seen)));
        }
        return;
      case "TSParameterProperty":
        typePattern(scope, pattern.parameter, from);
        return;
      default:
    }
  };

  /**
   * The names of a pattern, each with what it gets out of `source`, when that is known.
   */
  const bound = (
    pattern: Loose,
    source: Source,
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
        bound(pattern.left, orDefault(pattern, source), add);
        return;
      case "ArrayPattern":
        for (const element of pattern.elements) {
          bound(element, () => unknown, add);
        }
        return;
      case "ObjectPattern":
        for (const property of pattern.properties) {
          bound(property.value ?? property.argument, () => unknown, add);
        }
        return;
      case "RestElement":
        bound(pattern.argument, () => unknown, add);
        return;
      case "TSParameterProperty":
        bound(pattern.parameter, source, add);
        return;
      default:
    }
  };

  /**
   * The elements the callback at `path` is handed as parameter `at`.
   */
  const handed = (path: ASTPath<Node>, at: number): Typed | undefined => {
    const call: Loose = path.parent?.node;
    const callee = call?.arguments?.[0] === path.node ? call.callee : undefined;
    return isMember(callee) && callbacks[callee.property.name]?.includes(at)
      ? (seen) => shapeOf(path.parent, callee.object, seen)?.element
      : undefined;
  };

  // NOTE: React's state by its setter, and refs: what they are given beside their declaration.
  const stateOf = new Map<Declaration, Declaration>();
  const refs = new Map<Declaration, Source[]>();

  /**
   * The value handed to a hook or a setter, at `node` of `holder`: a function is called for it.
   */
  const given = (
    owner: ASTPath<Node>,
    ...at: [string, number] | [string, string, number]
  ): Source => {
    const path = owner.get(...at) as ASTPath<Node>;
    const node: Loose = path.value;
    if (node === undefined) {
      return () => missing;
    }
    return isInline(node)
      ? (seen, loose) => resultOf(path, loose, seen) ?? unknown
      : (seen, loose) => possible(path, node, loose, seen);
  };

  /**
   * `const [at, setAt] = useState(…)`, `const at = useRef(…)` and `useMemo`, `false` for another
   * declaration.
   */
  const hooked = (scope: object, at: ASTPath<Node>, declarator: Loose): boolean => {
    const { id, init } = declarator;
    const hook = hookOf(init);
    const pair = hook === "useState" && id.type === "ArrayPattern";
    const state = pair ? id.elements[0] : hook === "useState" ? undefined : id;
    if (hook === undefined || state?.type !== "Identifier") {
      return false;
    }
    const typeArgument = annotated.typeArguments.get(init);
    const initial = given(at, "init", "arguments", 0);
    const declaration = declare(scope, state);
    if (hook === "useRef") {
      const assigned: Source[] = [initial];
      refs.set(declaration, assigned);
      declaration.sources.push(() => scalar);
      declaration.type = (seen) => {
        const all = union(assigned.map((source) => source(seen, false)));
        let current: Shape | undefined = typeArgument;
        if (typeArgument?.date) {
          current = {
            date: true,
            other: typeArgument.other || (all.other && !all.nullish),
            nullish: typeArgument.nullish || all.nullish,
          };
        } else if (all.date) {
          current = all;
        }
        return current && { ...scalar, properties: { current } };
      };
      return true;
    }
    declaration.sources.push(initial);
    declaration.written.push(initial);
    if (typeArgument !== undefined) {
      declaration.type = () => typeArgument;
    }
    const setter = pair ? id.elements[1] : undefined;
    if (setter?.type === "Identifier") {
      const own = declare(scope, setter);
      own.sources.push(() => unknown);
      stateOf.set(own, declaration);
    }
    return true;
  };

  const paths = root.find(j.Node).paths() as ASTPath<Node>[];

  // Declarations first, then what is assigned to them.
  for (const path of paths) {
    const node: Loose = path.node;
    defaults = path;
    if (node.type === "VariableDeclaration") {
      const scope = scopeOf(path.parent, node.kind === "var");
      const loop: Loose = path.parent.node;
      const over = loop.left === node ? loop : undefined;
      node.declarations.forEach((declarator: Loose, index: number) => {
        const at = path.get("declarations", index) as ASTPath<Node>;
        const { id } = declarator;
        if (id?.type === undefined) {
          return;
        }
        if (!over && hooked(scope, at, declarator)) {
          return;
        }
        const plain = id.type === "Identifier";
        const source: Source =
          over || !plain
            ? () => unknown
            : (seen, loose) =>
                declarator.init ? possible(at, declarator.init, loose, seen) : missing;
        bound(id, source, (name, each) => {
          const declaration = declare(scope, name);
          declaration.only =
            declaration.sources.length === 0 && name === id && declarator.init
              ? { path: at, node: () => declarator.init }
              : undefined;
          if (node.kind === "var" && !over) {
            declaration.hoisted = { block: scopeOf(path.parent, false), end: node.end };
          }
          declaration.sources.push(each);
          if (declarator.init && plain) {
            declaration.written.push(each);
          }
        });
        if (over) {
          typePattern(scope, id, (seen) =>
            over.type === "ForOfStatement"
              ? shapeOf(path.parent, over.right, seen)?.element
              : undefined
          );
        } else {
          // NOTE: A name without a type has that of its value, when it is given nothing else.
          typePattern(scope, id, (seen) => {
            const only = plain && scopes.get(scope)!.get(id.name)!.only;
            return only || (!plain && declarator.init)
              ? shapeOf(at, declarator.init, seen)
              : undefined;
          });
        }
      });
    } else if (isFunction(node)) {
      if (node.type === "FunctionDeclaration" && node.id) {
        const declaration = declare(scopeOf(path.parent, false), node.id);
        declaration.fn = path;
        declaration.sources.push(() => unknown);
      }
      // NOTE: `setAt((previous) => …)` is handed the state.
      const call: Loose = path.parent?.node;
      const setter =
        call?.type === "CallExpression" &&
        call.arguments[0] === node &&
        call.callee.type === "Identifier"
          ? find(path, call.callee.name)
          : undefined;
      const stated = setter && stateOf.get(setter);
      node.params.forEach((param: Loose, index: number) => {
        const pattern = param.type === "TSParameterProperty" ? param.parameter : param;
        const state = index === 0 ? stated : undefined;
        bound(
          pattern,
          state ? (seen, loose) => valueOf(state, loose, seen) : () => unknown,
          (name, each) => {
            const declaration = declare(node, name);
            declaration.sources.push(each);
            if (pattern.type === "AssignmentPattern" && pattern.left === name) {
              declaration.written.push((seen, loose) => possible(path, pattern.right, loose, seen));
            }
          }
        );
        const list = handed(path, index);
        typePattern(node, pattern, list ?? ((seen) => state?.type?.(seen)));
      });
    } else if (node.type === "CatchClause" && node.param) {
      bound(
        node.param,
        () => unknown,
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
    defaults = path;
    bound(target, source, (id, each) => {
      const declaration = find(path, id.name);
      if (declaration) {
        declaration.only = undefined;
        declaration.sources.push(each);
        declaration.written.push(each);
      }
    });
  };
  /**
   * What React's setters and refs are given, away from their declaration.
   */
  const hookWrites = (path: ASTPath<Node>): void => {
    const node: Loose = path.node;
    if (node.type === "CallExpression" && node.callee.type === "Identifier") {
      const setter = find(path, node.callee.name);
      const state = setter && stateOf.get(setter);
      if (state) {
        const source = given(path, "arguments", 0);
        state.sources.push(source);
        state.written.push(source);
      }
    } else if (node.type === "Identifier") {
      // NOTE: A setter passed on may be handed anything, unless the state's type says what.
      const setter = find(path, node.name);
      const state = setter && stateOf.get(setter);
      if (state && !state.type && !contained(path)) {
        state.sources.push(() => unknown);
        state.written.push(() => unknown);
      }
    } else if (node.type === "AssignmentExpression") {
      const { left } = node;
      if (isMember(left) && !left.computed && left.property.name === "current") {
        const ref = find(path, left.object.name);
        refs.get(ref!)?.push((seen, loose) => possible(path, node.right, loose, seen));
      }
    }
  };

  /**
   * Whether the method `name` of a list, called with `args` at `path`, only reads it.
   */
  const reads = (path: ASTPath<Node>, name: string, [callback]: Loose[]): boolean => {
    if (reading.has(name)) {
      return true;
    }
    if (!iterating.has(name) || callback === undefined) {
      return false;
    }
    let fn: Loose = callback;
    if (callback.type === "Identifier") {
      if (callback.name === "Boolean") {
        return true;
      }
      const declaration = find(path, callback.name);
      fn = declaration?.fn?.node ?? declaration?.only?.node();
    }
    // NOTE: The list is the third argument, the fourth of `reduce`. `arguments` has them all.
    const limit = name.startsWith("reduce") ? 3 : 2;
    return (
      (isInline(fn) || fn?.type === "FunctionDeclaration") &&
      fn.params.length <= limit &&
      fn.params.every((each: Loose) => each.type !== "RestElement") &&
      (fn.type === "ArrowFunctionExpression" ||
        j(fn).find(j.Identifier, { name: "arguments" }).size() === 0)
    );
  };

  /**
   * Whether the value at `path` only goes where it is read: into a text, or to `dayjs.max()` and
   * `min()`.
   */
  const onlyRead = (path: ASTPath<Node>): boolean => {
    const parent: Loose = path.parent.node;
    const { node } = path;
    if (parent.type === "TemplateLiteral") {
      return path.parent.parent.node.type !== "TaggedTemplateExpression";
    }
    let current = path;
    while (
      /^(ObjectExpression|ArrayExpression|ObjectProperty|Property)$/.test(current.parent.node.type)
    ) {
      current = current.parent;
    }
    const call: Loose = current.parent.node;
    if (!/^(Optional)?CallExpression$/.test(call.type) || call.arguments[0] !== current.node) {
      return false;
    }
    const { callee } = call;
    const global = (name: string): boolean => find(path, name) === undefined;
    if (callee.type === "Identifier") {
      return current.node === node && callee.name === "String" && global("String");
    }
    if (!isMember(callee) || callee.computed) {
      return false;
    }
    const owner: string = callee.object.name;
    const name: string = callee.property.name;
    if (owner === "JSON" && name === "stringify") {
      // NOTE: A replacer is handed the list.
      const replacer = call.arguments[1];
      return (
        global("JSON") &&
        (replacer === undefined || /^(NullLiteral|Literal|ArrayExpression)$/.test(replacer.type))
      );
    }
    return current.node === node && /^(max|min)$/.test(name) && isFactory(path, owner);
  };

  /**
   * What is put into the list a name holds, by the use of the name at `path`. Only what is known to
   * read it, and `push` and `unshift`, keep it followed.
   */
  const listWrites = (path: ASTPath<Node>): void => {
    const node: Loose = path.node;
    const parent: Loose = path.parent?.node;
    if (
      node.type !== "Identifier" ||
      parent.type === "TSTypeQuery" ||
      (isMember(parent) && !parent.computed && parent.property === node) ||
      (/Property|Method/.test(parent.type) && !parent.computed && parent.value !== node)
    ) {
      return;
    }
    const declaration = find(path, node.name);
    if (declaration === undefined || !isLocalList(declaration)) {
      return;
    }
    const put = (source: Source): void => {
      (declaration.puts ??= []).push(source);
    };
    if (node === declaration.id) {
      // NOTE: Another module may put anything into an exported list.
      if (path.parent.parent?.parent?.node.type === "ExportNamedDeclaration") {
        put(() => unknown);
      }
      return;
    }
    if (
      (parent.type === "ForOfStatement" && parent.right === node) ||
      (parent.type === "SpreadElement" && parent.argument === node) ||
      (parent.type === "AssignmentExpression" && parent.left === node)
    ) {
      return;
    }
    if (!isMember(parent) || parent.object !== node) {
      if (!onlyRead(path)) {
        put(() => unknown);
      }
      return;
    }
    const member = path.parent as ASTPath<Node>;
    const outer: Loose = member.parent.node;
    if (parent.computed) {
      if (/^(String|Template)Literal$/.test(parent.property.type) || changes(member)) {
        put(() => unknown);
      }
      return;
    }
    const name: string = parent.property.name;
    if (/^(Optional)?CallExpression$/.test(outer.type) && outer.callee === parent) {
      if (name === "push" || name === "unshift") {
        for (const each of outer.arguments) {
          put((seen, loose) =>
            each.type === "SpreadElement"
              ? (elements(member.parent, each.argument) ?? unknown)
              : possible(member.parent, each, loose, seen)
          );
        }
      } else if (!reads(member, name, outer.arguments)) {
        put(() => unknown);
      }
    } else if (name !== "length" || changes(member)) {
      put(() => unknown);
    }
  };

  /**
   * Whether the name holds a list the file writes, or a copy of one, with no type of its own.
   */
  const isLocalList = ({ id, only }: Declaration): boolean => {
    let init: Loose = only?.node();
    while (
      init &&
      /^(TSNonNullExpression|TSSatisfiesExpression|ParenthesizedExpression|TSAsExpression)$/.test(
        init.type
      )
    ) {
      if (annotated.shapes.has(init)) {
        return false;
      }
      init = init.expression;
    }
    return (
      !annotated.shapes.has(id) &&
      (init?.type === "ArrayExpression" ||
        (init?.type === "CallExpression" && isMember(init.callee)))
    );
  };

  for (const path of paths) {
    const node: Loose = path.node;
    hookWrites(path);
    listWrites(path);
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
    const declared = annotated.returns.get(declaration.id);
    if (declared?.date && !awaited) {
      return of(declared);
    }
    return fn && Boolean((fn.node as Loose).async) === awaited
      ? resultOf(fn, loose, seen)
      : undefined;
  };

  /**
   * What the function at `fn` returns.
   */
  const resultOf = (fn: ASTPath<Node>, loose: boolean, seen: Set<object>): Possible | undefined => {
    const node: Loose = fn.node;
    if (node.generator) {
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

  // NOTE: The lists whose puts are being read: `l.push(l[0])` adds nothing.
  const filling = new Set<Declaration>();

  /**
   * The shape of a list, with what is put into it.
   */
  const filled = (
    declaration: Declaration,
    shape: Shape | undefined,
    seen: Set<object>
  ): Shape | undefined => {
    const { element } = shape ?? {};
    const { puts } = declaration;
    if (element === undefined || puts === undefined) {
      return shape;
    }
    if (filling.has(declaration)) {
      cycles++;
      return shape;
    }
    filling.add(declaration);
    const all = union([of(element), ...puts.map((source) => source(new Set(seen), false))]);
    filling.delete(declaration);
    return {
      ...shape!,
      element: { ...element, date: all.date, other: all.other, nullish: all.nullish },
    };
  };

  /**
   * What a type says `node` is, read at `path`.
   */
  const shapeOf = (
    path: ASTPath<Node>,
    node: Loose,
    seen = new Set<object>()
  ): Shape | undefined => {
    const own = annotated.shapes.get(node);
    if (own !== undefined) {
      return own;
    }
    const inside = (next: Loose): Shape | undefined => shapeOf(path, next, seen);
    switch (node.type) {
      case "Identifier": {
        const declaration = find(path, node.name);
        if (declaration?.type === undefined || seen.has(declaration)) {
          return undefined;
        }
        return filled(declaration, declaration.type(new Set(seen).add(declaration)), seen);
      }
      case "TSNonNullExpression": {
        const shape = inside(node.expression);
        return shape && { ...shape, nullish: false };
      }
      case "ParenthesizedExpression":
      case "TSAsExpression":
      case "TSSatisfiesExpression":
        return inside(node.expression);
      case "AwaitExpression":
        return inside(node.argument);
      case "MemberExpression":
      case "OptionalMemberExpression": {
        const object = inside(node.object);
        if (node.computed) {
          return elementOf(object);
        }
        const shape = object?.properties?.[node.property.name];
        return shape && { ...shape, nullish: shape.nullish || isOptional(node) };
      }
      case "ArrayExpression": {
        const all = node.elements.map((each: Loose) => {
          if (each?.type === "SpreadElement") {
            return inside(each.argument)?.element ?? unknown;
          }
          return each ? possible(path, each, false, seen) : unknown;
        });
        const found = union(all);
        return found.date ? { ...scalar, element: found } : undefined;
      }
      case "CallExpression":
      case "OptionalCallExpression": {
        const { callee } = node;
        if (callee.type === "Identifier") {
          const declaration = find(path, callee.name);
          return declaration && annotated.returns.get(declaration.id);
        }
        if (!isMember(callee) || callee.computed) {
          return undefined;
        }
        const name: string = callee.property.name;
        if (picks.has(name)) {
          return elementOf(inside(callee.object));
        }
        if (name === "from" && callee.object.name === "Array" && node.arguments.length === 1) {
          return inside(node.arguments[0]);
        }
        return keeps.has(name) ? inside(callee.object) : undefined;
      }
      default:
        return undefined;
    }
  };

  const elements = (path: ASTPath<Node>, node: Loose): Possible | undefined => {
    const element = shapeOf(path, node)?.element;
    return element?.date ? of(element) : undefined;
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
      if (name === "undefined") {
        return missing;
      }
      return name === "NaN" || name === "Infinity" ? scalar : unknown;
    }
    if (seen.has(declaration)) {
      cycles++;
      return none;
    }
    const value = valueOf(declaration, loose, seen);
    return early(path, declaration) ? { ...value, nullish: true } : value;
  };

  /**
   * Whether a `var` may be read at `path` before it has its value: outside its block, or above it.
   */
  const early = (path: ASTPath<Node>, { hoisted }: Declaration): boolean => {
    if (hoisted === undefined) {
      return false;
    }
    let inside = false;
    let start: number | undefined;
    for (let current: ASTPath<Node> | null = path; current; current = current.parent) {
      start ??= (current.node as Loose)?.start;
      inside ||= current.node === hoisted.block;
    }
    return !inside || (start !== undefined && start < hoisted.end);
  };

  const valueOf = (declaration: Declaration, loose: boolean, seen: Set<object>): Possible => {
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
    const shape = declaration.type?.(inner);
    if (shape === undefined) {
      return union(declaration.sources.map((source) => source(inner, loose)));
    }
    // NOTE: The type is trusted for what can't be read, not for a text or a number in plain sight.
    const written = declaration.written.map((source) => source(inner, loose));
    return {
      date: shape.date,
      other: shape.other || written.some((each) => each.other && !each.nullish),
      nullish: Boolean(id.optional) || shape.nullish || written.some((each) => each.nullish),
      unsure: of(shape).unsure,
    };
  };

  const possible = (
    path: ASTPath<Node>,
    node: Loose,
    loose = false,
    seen = new Set<object>()
  ): Possible => {
    const value = (next: Loose): Possible => possible(path, next, loose, seen);
    if (isYugajs(node)) {
      return scalar;
    }
    const casted = annotated.shapes.get(node);
    const cast = casted !== undefined && casted.date && !casted.other;
    switch (node.type) {
      case "TSNonNullExpression":
      case "ParenthesizedExpression":
      case "TSAsExpression":
      case "TSSatisfiesExpression":
      case "TSTypeAssertion": {
        const inner = value(node.expression);
        // NOTE: A cast is trusted as an annotation is, unless what is cast may visibly be missing.
        return cast ? { ...date, nullish: inner.date && inner.nullish } : inner;
      }
      case "Identifier":
        return named(path, node.name, loose, seen);
      case "NullLiteral":
        return missing;
      case "ConditionalExpression":
        return union([value(node.consequent), value(node.alternate)]);
      case "LogicalExpression": {
        const left = value(node.left);
        const right = value(node.right);
        if (node.operator !== "&&") {
          return { ...union([left, right]), nullish: right.nullish };
        }
        // NOTE: A date is truthy, anything else may be the value.
        return left.other
          ? { date: right.date, other: true, nullish: left.nullish || right.nullish }
          : { ...right, nullish: left.nullish || right.nullish };
      }
      case "SequenceExpression":
        return value(node.expressions.at(-1));
      case "AssignmentExpression":
        return node.operator === "=" ? value(node.right) : unknown;
      case "AwaitExpression": {
        const { argument } = node;
        const result =
          argument.type === "CallExpression" && argument.callee.type === "Identifier"
            ? returned(path, argument.callee.name, true, loose, seen)
            : undefined;
        return result ?? value(argument);
      }
      case "MemberExpression":
      case "OptionalMemberExpression": {
        if (cast) {
          return { ...date, nullish: true };
        }
        const shape = shapeOf(path, node, seen);
        if (shape) {
          return of(shape);
        }
        // NOTE: A date's field (`d.year`) and a length are numbers.
        const known =
          !node.computed && (node.property.name === "length" || surely(value(node.object)));
        return known ? scalar : unknown;
      }
      case "CallExpression":
      case "OptionalCallExpression":
        return called(path, node, loose, seen);
      case "ObjectExpression":
      case "ArrayExpression":
        return holder;
      case "NewExpression":
        return node.callee.name === "Date" ? scalar : holder;
      default:
        return /Literal$|^(BinaryExpression|UnaryExpression|UpdateExpression)$/.test(node.type)
          ? scalar
          : unknown;
    }
  };

  /**
   * `dayjs.max` and `min`: surely a date only when one of those listed surely is.
   */
  const extreme = (
    path: ASTPath<Node>,
    args: Loose[],
    loose: boolean,
    seen: Set<object>
  ): Possible => {
    const items = args.length === 1 && args[0].type === "ArrayExpression" ? args[0].elements : args;
    const present = items.some((each: Loose) => {
      if (!each || each.type === "SpreadElement") {
        return false;
      }
      const value = possible(path, each, loose, seen);
      return surely(value) && !value.nullish;
    });
    return { ...date, nullish: !present };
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
      if (primitives.has(callee.name)) {
        return scalar;
      }
      return returned(path, callee.name, false, loose, seen) ?? unknown;
    }
    if (!isMember(callee) || callee.computed) {
      return unknown;
    }
    const name: string = callee.property.name;
    if (callee.object.type === "Identifier" && isFactory(path, callee.object.name)) {
      // NOTE: `dayjs.duration()`, `dayjs.locale()` and the like make no date.
      if (extremes.has(name)) {
        return extreme(path, node.arguments, loose, seen);
      }
      return creators.has(name) ? date : scalar;
    }
    if (picks.has(name)) {
      const each = elements(path, callee.object);
      if (each) {
        return { ...each, nullish: true };
      }
    }
    if (textual.has(name) || primitives.has(callee.object.name)) {
      return scalar;
    }
    // NOTE: What these make of a list of dates may be one, or hold them, unless a reduce starts from
    // a text or a number.
    if (/^(concat|flatMap|reduce|reduceRight)$/.test(name) && elements(path, callee.object)) {
      return name.startsWith("reduce") && isPrimitive(node.arguments[0], node.arguments[1])
        ? scalar
        : unknown;
    }
    // NOTE: A list's text is its elements'.
    if (name === "join") {
      return elements(path, callee.object) ? holder : scalar;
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
      unsure: receiver.unsure || (!moves && !loose),
    };
  };

  /**
   * The parameter `at` of the function of the file named `name`.
   */
  const parameter = (declaration: Declaration, at: number): Loose => {
    const init = declaration.only?.node();
    const fn: Loose =
      declaration.fn?.node ?? (init && init.type.endsWith("FunctionExpression") ? init : undefined);
    const param = fn?.params[at];
    return param?.type === "AssignmentPattern" ? param.left : param;
  };

  return {
    possible,
    elements,
    holds: (path, node) => hasDate(shapeOf(path, node)),
    follows: (path, name, at) => {
      if (methods.has(name)) {
        return true;
      }
      const declaration = find(path, name);
      return (
        declaration !== undefined &&
        (stateOf.has(declaration) || hasDate(annotated.shapes.get(parameter(declaration, at))))
      );
    },
    ref: (path, name) => {
      const declaration = find(path, name);
      return declaration !== undefined && refs.has(declaration);
    },
    only: (path, name) => {
      const only = find(path, name)?.only;
      return only && { path: only.path, node: only.node() };
    },
    typed: (path, name) => {
      const shape = find(path, name)?.type?.(new Set());
      return shape !== undefined && shape.date && !shape.other;
    },
  };
};
