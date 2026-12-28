import { getNodePath, type JSONPath, type Node } from 'jsonc-parser';

/** The keywords whose object holds schemas by name and is not a schema itself. */
const MAPS = new Set([
    '$defs',
    'definitions',
    'dependentSchemas',
    'patternProperties',
    'properties',
]);

/** The keywords whose value is a schema. */
const SINGLE = new Set([
    'additionalItems',
    'additionalProperties',
    'contains',
    'contentSchema',
    'else',
    'if',
    'items',
    'not',
    'propertyNames',
    'then',
    'unevaluatedItems',
    'unevaluatedProperties',
]);

/** The keywords whose value is a list of schemas. */
const LISTS = new Set(['allOf', 'anyOf', 'items', 'oneOf', 'prefixItems']);

/** The keywords under which nothing is a schema: data, and the names a discriminator maps. */
const DATA = new Set(['const', 'default', 'discriminator', 'enum', 'example', 'examples']);

/** Whether the step at a place of a path is a name somebody gave a schema, not a keyword. */
function isName(path: JSONPath, at: number): boolean {
    return MAPS.has(String(path[at - 1])) && !MAPS.has(String(path[at - 2]));
}

/** Whether a path goes through data, where no `$ref` calls anything. */
export function isData(path: JSONPath): boolean {
    return path.some((step, at) => DATA.has(String(step)) && !isName(path, at));
}

/** Whether what stands at a path is a schema by the keyword that holds it. */
export function isSchemaAt(path: JSONPath): boolean {
    const last = path.at(-1);

    if (path.length === 0) {
        return true;
    }

    if (isData(path)) {
        return false;
    }

    if (typeof last === 'number') {
        return LISTS.has(String(path.at(-2)));
    }

    return isName(path, path.length - 1) || SINGLE.has(String(last));
}

/** Whether an object takes a `$ref` at an offset: not data, and not one opening right there. */
function takes(node: Node, offset: number): boolean {
    return node.type === 'object' && node.offset !== offset && !isData(getNodePath(node));
}

/** The schema object an offset stands inside, the innermost; the whole document from outside. */
export function objectAt(root: Node, inner: Node, offset: number): Node {
    let node = inner;

    while (node.parent !== undefined && !takes(node, offset)) {
        node = node.parent;
    }

    if (node.type !== 'object') {
        return root;
    }

    return node;
}

/** A field name for a model among schemas by name, free of those already there. */
function fieldFor(taken: Node, name: string): string {
    const used = new Set(
        (taken.children ?? []).map((property): unknown => property.children?.[0]?.value),
    );
    const base = `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
    let field = base;

    for (let next = 2; used.has(field); next += 1) {
        field = `${base}${String(next)}`;
    }

    return field;
}

/** Where the `$ref` goes inside an object: in it, or in a new field when it names schemas. */
export function refPathIn(object: Node, name: string): JSONPath {
    const path = getNodePath(object);
    const named =
        path.length > 0 && MAPS.has(String(path.at(-1))) && !isName(path, path.length - 1);

    return named ? [...path, fieldFor(object, name), '$ref'] : [...path, '$ref'];
}
