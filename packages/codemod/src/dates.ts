/**
 * What a file's own type annotations say is a Day.js value, read before the file is changed.
 */
export interface Annotated {
  /**
   * Names declared with the type, casts to it and properties of it.
   */
  values: WeakSet<object>;
  /**
   * The names of functions declared to return it.
   */
  functions: WeakSet<object>;
  /**
   * Whether the type is imported through a local module.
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

/**
 * @param passes - Whether the export `name` of the local module `specifier` is the `Dayjs` type.
 */
export const annotatedDates = (
  program: object,
  passes: (specifier: string, name: string) => boolean
): Annotated => {
  let imported = false;
  const values = new WeakSet<object>();
  const functions = new WeakSet<object>();
  // NOTE: The names `Dayjs` is imported as, and those of the whole module.
  const types = new Set<string>();
  const modules = new Set<string>();
  const declared = new Map<string, Node[]>();
  walk(program as Node, (node) => {
    if (node.type === "ImportDeclaration" && /^dayjs(\/esm)?$/.test(node.source.value)) {
      for (const specifier of node.specifiers ?? []) {
        if (specifier.type !== "ImportSpecifier") {
          modules.add(specifier.local.name);
        } else if (specifier.imported.name === "Dayjs") {
          types.add(specifier.local.name);
        }
      }
    } else if (node.type === "ImportDeclaration") {
      for (const specifier of node.specifiers ?? []) {
        if (
          specifier.type === "ImportSpecifier" &&
          passes(node.source.value, specifier.imported.name)
        ) {
          types.add(specifier.local.name);
          imported = true;
        }
      }
    } else if (node.type === "TSInterfaceDeclaration") {
      declared.set(node.id!.name, (node.body as Node & { body: Node[] }).body);
    } else if (
      node.type === "TSTypeAliasDeclaration" &&
      node.typeAnnotation?.type === "TSTypeLiteral"
    ) {
      declared.set(node.id!.name, node.typeAnnotation.members);
    }
  });
  const isDateType = (type: Node | null | undefined): boolean => {
    if (type === undefined || type === null) {
      return false;
    }
    if (type.type === "TSTypeAnnotation") {
      return isDateType(type.typeAnnotation);
    }
    if (type.type === "TSUnionType") {
      const own = type.types.filter((member) => !/^TS(Null|Undefined)Keyword$/.test(member.type));
      return own.length > 0 && own.every(isDateType);
    }
    if (type.type !== "TSTypeReference") {
      return false;
    }
    const name = type.typeName;
    return name.type === "TSQualifiedName"
      ? modules.has(name.left.name) && name.right.name === "Dayjs"
      : types.has(name.name);
  };
  // NOTE: The date properties of a type literal, or of an interface of the file.
  const propertiesOf = (type: Node | null | undefined): string[] => {
    if (type?.type === "TSTypeAnnotation") {
      return propertiesOf(type.typeAnnotation);
    }
    const members: Node[] =
      type?.type === "TSTypeLiteral"
        ? type.members
        : type?.type === "TSTypeReference"
          ? (declared.get(type.typeName.name) ?? [])
          : [];
    return members
      .filter((member) => isDateType(member.typeAnnotation))
      .map((member) => member.key?.name);
  };
  // NOTE: By the class or the name that holds them.
  const owners: { scope: Node; object: string; property: string }[] = [];
  walk(program as Node, (node, parents) => {
    if (node.type === "Identifier") {
      if (isDateType(node.typeAnnotation)) {
        values.add(node);
      }
      const scope = parents.findLast(isFunction) ?? parents[0]!;
      for (const property of propertiesOf(node.typeAnnotation)) {
        owners.push({ scope, object: node.name, property });
      }
    } else if (node.type === "TSAsExpression" || node.type === "TSTypeAssertion") {
      if (isDateType(node.typeAnnotation)) {
        values.add(node);
      }
    } else if (/^(Class(Private)?)?Property(Definition)?$/.test(node.type)) {
      const scope = parents.findLast((parent) =>
        /^Class(Body|Declaration|Expression)$/.test(parent.type)
      );
      if (scope !== undefined && isDateType(node.typeAnnotation)) {
        owners.push({ scope, object: "this", property: node.key.name });
      }
    } else if (node.type === "TSParameterProperty") {
      const scope = parents.findLast((parent) =>
        /^Class(Body|Declaration|Expression)$/.test(parent.type)
      );
      const name = node.parameter.left ?? node.parameter;
      if (scope !== undefined && isDateType(name.typeAnnotation)) {
        owners.push({ scope, object: "this", property: name.name });
      }
    }
    if (isFunction(node) && isDateType(node.returnType)) {
      const parent = parents.at(-1);
      const name = node.id ?? (parent?.type === "VariableDeclarator" ? parent.id : undefined);
      if (name) {
        functions.add(name);
      }
    }
  });
  for (const { scope, object, property } of owners) {
    walk(scope, (node) => {
      if (
        (node.type === "MemberExpression" || node.type === "OptionalMemberExpression") &&
        !node.computed &&
        node.property.name === property &&
        (object === "this" ? node.object.type === "ThisExpression" : node.object.name === object)
      ) {
        values.add(node);
      }
    });
  }
  return { values, functions, imported };
};
