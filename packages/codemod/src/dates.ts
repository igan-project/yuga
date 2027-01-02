/**
 * What a type says a value is: a Day.js date, something else, `null` or `undefined`, and what a
 * list or an object of the type holds.
 */
export interface Shape {
  date: boolean;
  other: boolean;
  nullish: boolean;
  /**
   * Whether it may be `null`: a default doesn't replace that.
   */
  null?: boolean;
  element?: Shape;
  properties?: Record<string, Shape>;
}

/**
 * What a file's own type annotations say of its values, read before the file is changed.
 */
export interface Annotated {
  /**
   * By the annotated node: a name, a pattern, a cast, a property of `this`.
   */
  shapes: WeakMap<object, Shape>;
  /**
   * What a function is declared to return, by its name.
   */
  returns: WeakMap<object, Shape>;
  /**
   * The type argument of a call (`useState<Dayjs>`), by the call: its type is renamed later.
   */
  typeArguments: WeakMap<object, Shape>;
  /**
   * Whether a type with dates is imported through a local module.
   */
  imported: boolean;
}

/**
 * The fields of a parser's node that are read here.
 */
interface Node {
  type: string;
  name: string;
  value: string;
  computed?: boolean;
  optional?: boolean;
  async?: boolean;
  body: Node;
  id?: Node | null;
  key: Node;
  left: Node;
  right: Node;
  local: Node;
  imported: Node;
  source: Node;
  object: Node;
  property: Node;
  parameter: Node;
  typeName: Node;
  elementType: Node;
  argument: Node;
  elementTypes: Node[];
  expression: Node;
  extends?: Node[];
  literal?: Node;
  typeParameters?: { params: Node[] };
  typeArguments?: { params: Node[] };
  typeAnnotation?: Node | null;
  returnType?: Node | null;
  members: Node[];
  types: Node[];
  specifiers?: Node[];
}

type Child = Node | Node[] | string | number | boolean | null | undefined;

const isNode = (value: Child): value is Node =>
  typeof value === "object" && value !== null && "type" in value;

const walk = (node: Node, visit: (node: Node, parents: Node[]) => void, parents: Node[] = []) => {
  visit(node, parents);
  const inner = [...parents, node];
  for (const [key, value] of Object.entries(node) as [string, Child][]) {
    if (key !== "comments" && key !== "loc") {
      for (const child of [value].flat()) {
        if (isNode(child)) {
          walk(child, visit, inner);
        }
      }
    }
  }
};

const isFunction = (node: Node | undefined): boolean =>
  node !== undefined && /Function|Method/.test(node.type) && !node.type.startsWith("TS");

const isDate = (shape: Shape): boolean => shape.date && !shape.other;

/**
 * Whether a date is anywhere in a value of the shape.
 */
export const hasDate = (shape: Shape | undefined): boolean =>
  shape !== undefined &&
  (shape.date || hasDate(shape.element) || Object.values(shape.properties ?? {}).some(hasDate));

/**
 * Reads types as shapes. `declared` are the file's interfaces and type aliases, `isDayjs` whether a
 * reference is Day.js's type, `imported` the shape of a name from another module.
 */
export const shapeReader = (
  declared: ReadonlyMap<string, object>,
  isDayjs: (reference: object) => boolean,
  imported: (name: string) => Shape | undefined
): ((type: object | null | undefined) => Shape | undefined) => {
  const read = new Map<string, Shape | undefined>();
  const scalar: Shape = { date: false, other: true, nullish: false };

  const membersOf = (members: Node[]): Shape => ({
    ...scalar,
    properties: Object.fromEntries(
      members.flatMap((member) => {
        const shape = shapeOf(member.typeAnnotation);
        const name = member.key?.name ?? member.key?.value;
        return shape && name !== undefined
          ? [[name, member.optional ? { ...shape, nullish: true } : shape]]
          : [];
      })
    ),
  });

  const named = (name: string): Shape | undefined => {
    const node = declared.get(name) as Node | undefined;
    if (node === undefined) {
      return imported(name);
    }
    if (read.has(name)) {
      return read.get(name);
    }
    // NOTE: A type that holds itself stops here.
    read.set(name, undefined);
    let shape: Shape | undefined;
    if (node.type === "TSTypeAliasDeclaration") {
      shape = shapeOf(node.typeAnnotation);
    } else {
      const own = membersOf((node.body as Node & { body: Node[] }).body);
      const parents = (node.extends ?? []).map((parent) => {
        const reference = parent.expression as Node | undefined;
        return reference?.name === undefined ? undefined : named(reference.name);
      });
      shape = {
        ...own,
        properties: Object.assign({}, ...parents.map((p) => p?.properties), own.properties),
      };
    }
    read.set(name, shape);
    return shape;
  };

  // NOTE: A tuple is read as a list of all it holds.
  const tupleOf = (members: Node[]): Shape => {
    const all = members.map((each) => {
      if (each.type === "TSRestType") {
        return shapeOf(each.typeAnnotation)?.element;
      }
      if (each.type === "TSOptionalType") {
        const shape = shapeOf(each.typeAnnotation);
        return shape && { ...shape, nullish: true };
      }
      return shapeOf(each.type === "TSNamedTupleMember" ? each.elementType : each);
    });
    if (!all.some((each) => each?.date)) {
      return scalar;
    }
    const element = {
      date: true,
      other: all.some((each) => each === undefined || each.other),
      nullish: all.some((each) => each?.nullish),
    };
    return { ...scalar, element };
  };

  const shapeOf = (input: object | null | undefined): Shape | undefined => {
    const type = input as Node | null | undefined;
    if (type === undefined || type === null) {
      return undefined;
    }
    if (/^TS(TypeAnnotation|ParenthesizedType|TypeOperator)$/.test(type.type)) {
      return shapeOf(type.typeAnnotation);
    }
    switch (type.type) {
      case "TSUnionType": {
        const own = type.types.filter((each) => !/^TS(Null|Undefined)Keyword$/.test(each.type));
        const nullish = own.length < type.types.length;
        const isNull = type.types.some((each) => each.type === "TSNullKeyword");
        const shapes = own.map(shapeOf);
        // NOTE: One member that isn't read leaves a union with a date a mix.
        if (!shapes.some((each) => each?.date) && shapes.includes(undefined)) {
          return undefined;
        }
        const first = shapes.length === 1 ? shapes[0] : undefined;
        return {
          ...first,
          date: shapes.some((each) => each?.date),
          other: shapes.some((each) => each === undefined || each.other),
          nullish: nullish || shapes.some((each) => each?.nullish),
          null: isNull || shapes.some((each) => each?.null),
        };
      }
      case "TSNullKeyword":
        return { date: false, other: false, nullish: true, null: true };
      case "TSUndefinedKeyword":
        return { date: false, other: false, nullish: true };
      case "TSStringKeyword":
      case "TSNumberKeyword":
      case "TSBooleanKeyword":
      case "TSBigIntKeyword":
      case "TSLiteralType":
      case "TSTemplateLiteralType":
        return scalar;
      case "TSArrayType": {
        const element = shapeOf(type.elementType);
        return { ...scalar, ...(element && { element }) };
      }
      case "TSTupleType":
        return tupleOf(type.elementTypes);
      case "TSTypeLiteral":
        return membersOf(type.members);
      case "TSTypeReference": {
        if (isDayjs(type)) {
          return { date: true, other: false, nullish: false };
        }
        const name = type.typeName?.name;
        if (name === undefined) {
          return undefined;
        }
        if (/^(Readonly)?Array$/.test(name)) {
          const element = shapeOf((type.typeParameters ?? type.typeArguments)?.params[0]);
          return { ...scalar, ...(element && { element }) };
        }
        return name === "Date" ? scalar : named(name);
      }
      default:
        return undefined;
    }
  };
  return shapeOf;
};

/**
 * @param passes - What the export `name` of the local module `specifier` is: the `Dayjs` type, or a
 *   type that holds dates.
 */
export const annotatedDates = (
  program: object,
  passes: (specifier: string, name: string) => Shape | undefined,
  {
    from = (source: string) => /^dayjs(\/esm)?$/.test(source),
    type: dateType = "Dayjs",
    also = undefined as ((reference: object) => boolean) | undefined,
  } = {}
): Annotated => {
  let imported = false;
  const shapes = new WeakMap<object, Shape>();
  const returns = new WeakMap<object, Shape>();
  const typeArguments = new WeakMap<object, Shape>();
  // NOTE: The names `Dayjs` is imported as, and those of the whole module.
  const types = new Set<string>();
  const modules = new Set<string>();
  const declared = new Map<string, Node>();
  const others = new Map<string, Shape>();
  walk(program as Node, (node) => {
    if (node.type === "ImportDeclaration" && from(node.source.value)) {
      for (const specifier of node.specifiers ?? []) {
        // NOTE: yugajs's namespace (`yuga.Yuga`) is the named import, Day.js's the default one.
        if (specifier.type !== "ImportSpecifier" || specifier.imported.name === "yuga") {
          modules.add(specifier.local.name);
        } else if (specifier.imported.name === dateType) {
          types.add(specifier.local.name);
        }
      }
    } else if (node.type === "ImportDeclaration") {
      for (const specifier of node.specifiers ?? []) {
        const shape =
          specifier.type === "ImportSpecifier"
            ? passes(node.source.value, specifier.imported.name)
            : undefined;
        if (shape !== undefined) {
          others.set(specifier.local.name, shape);
          imported = true;
        }
      }
    } else if (/^TS(Interface|TypeAlias)Declaration$/.test(node.type)) {
      declared.set(node.id!.name, node);
    }
  });
  const shapeOf = shapeReader(
    declared,
    (reference) => {
      const name = (reference as Node).typeName;
      if (also?.(reference)) {
        return true;
      }
      return name.type === "TSQualifiedName"
        ? modules.has(name.left.name) && name.right.name === dateType
        : types.has(name.name);
    },
    (name) => others.get(name)
  );
  /**
   * Records what the annotation says of `node`.
   */
  const note = (node: object, type: Node | null | undefined): void => {
    const shape = shapeOf(type);
    if (shape !== undefined) {
      shapes.set(node, shape);
    }
  };
  // NOTE: The typed properties of a class, by the class.
  const owners: { scope: Node; property: string; type: Node }[] = [];
  const classOf = (parents: Node[]): Node | undefined =>
    parents.findLast((parent) => /^Class(Body|Declaration|Expression)$/.test(parent.type));
  walk(program as Node, (node, parents) => {
    if (/^(Identifier|ObjectPattern|ArrayPattern)$/.test(node.type)) {
      note(node, node.typeAnnotation);
    } else if (node.type === "CallExpression") {
      const shape = shapeOf((node.typeParameters ?? node.typeArguments)?.params[0]);
      if (shape !== undefined) {
        typeArguments.set(node, shape);
      }
    } else if (node.type === "RestElement") {
      note(node.argument, node.typeAnnotation);
    } else if (node.type === "TSAsExpression" || node.type === "TSTypeAssertion") {
      const shape = shapeOf(node.typeAnnotation);
      // NOTE: A cast to a date, or to what holds them: `as unknown` says nothing.
      if (shape !== undefined && (isDate(shape) || (!shape.date && hasDate(shape)))) {
        shapes.set(node, shape);
      }
    } else if (/^(Class(Private)?)?Property(Definition)?$/.test(node.type)) {
      const scope = classOf(parents);
      if (scope !== undefined && node.typeAnnotation) {
        owners.push({ scope, property: node.key.name, type: node.typeAnnotation });
      }
    } else if (node.type === "TSParameterProperty") {
      const scope = classOf(parents);
      const name = node.parameter.left ?? node.parameter;
      if (scope !== undefined && name.typeAnnotation) {
        owners.push({ scope, property: name.name, type: name.typeAnnotation });
      }
    }
    if (isFunction(node)) {
      const parent = parents.at(-1);
      const holder = parent?.type === "VariableDeclarator" ? parent.id : undefined;
      const name = node.id ?? holder;
      const shape = shapeOf(node.returnType);
      if (name && shape !== undefined) {
        returns.set(name, shape);
      }
      // NOTE: `const C: React.FC<Props> = ({ at }) => …`.
      const component = holder?.typeAnnotation?.typeAnnotation;
      const kind = component?.typeName?.right?.name ?? component?.typeName?.name;
      if (component && /^(FC|VFC|FunctionComponent)$/.test(kind ?? "")) {
        const params = (node as Node & { params: Node[] }).params;
        const props = shapeOf((component.typeParameters ?? component.typeArguments)?.params[0]);
        if (params[0] && props !== undefined) {
          shapes.set(params[0], props);
        }
      }
    }
  });
  for (const { scope, property, type } of owners) {
    walk(scope, (node) => {
      if (
        (node.type === "MemberExpression" || node.type === "OptionalMemberExpression") &&
        !node.computed &&
        node.property.name === property &&
        node.object.type === "ThisExpression"
      ) {
        note(node, type);
      }
    });
  }
  return { shapes, returns, typeArguments, imported };
};
