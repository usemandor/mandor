import { findNodeAtLocation, getNodePath, parseTree, type JSONPath, type Node } from 'jsonc-parser';

import type { InstanceType, SchemaDialect } from './schema-keywords.js';

/** A schema document read once: its tree, which may be half written, and its dialect. */
export type SchemaDocument = {
    dialect: SchemaDialect;
    root: Node | undefined;
};

/** Reads a schema document as it stands, however broken the text is while it is typed. */
export function readSchemaDocument(text: string): SchemaDocument {
    const root = parseTree(text, [], { allowTrailingComma: true });
    const named = root === undefined ? undefined : findNodeAtLocation(root, ['$schema']);
    const said = typeof named?.value === 'string' ? named.value : '';

    return { dialect: said.includes('draft-07') ? 'draft-07' : '2020-12', root };
}

/** The object a path names, or nothing when the path lands on no object. */
export function objectAt(document: SchemaDocument, path: JSONPath): Node | undefined {
    if (document.root === undefined) {
        return undefined;
    }

    const node = path.length === 0 ? document.root : findNodeAtLocation(document.root, path);

    if (node?.type !== 'object') {
        return undefined;
    }

    return node;
}

/** The keys an object has written, in the order they stand. */
export function keysOf(node: Node | undefined): string[] {
    return (node?.children ?? []).flatMap((member) => {
        const key: unknown = member.children?.[0]?.value;

        return typeof key === 'string' ? [key] : [];
    });
}

/** The value one key of an object holds, or nothing when the key is not written. */
export function memberOf(node: Node | undefined, key: string): Node | undefined {
    const member = node?.children?.find((child) => child.children?.[0]?.value === key);

    return member?.children?.[1];
}

/** The strings an array holds, leaving out any item that is not one. */
export function stringsOf(node: Node | undefined): string[] {
    if (node?.type === 'string' && typeof node.value === 'string') {
        return [node.value];
    }

    return (node?.children ?? []).flatMap((item) =>
        typeof item.value === 'string' && item.type === 'string' ? [item.value] : [],
    );
}

/** The type names that narrow what a schema applies to; `boolean` and `null` take no keyword. */
const KINDS: Partial<Record<string, InstanceType>> = {
    array: 'array',
    integer: 'number',
    number: 'number',
    object: 'object',
    string: 'string',
};

/** The instance types a `type` keyword names, `integer` read as the number it is. */
export function declaredTypes(schema: Node | undefined): InstanceType[] {
    return stringsOf(memberOf(schema, 'type')).flatMap((name) => {
        const kind = KINDS[name];

        return kind === undefined ? [] : [kind];
    });
}

/**
 * A token of a pointer in a `$ref`: `~` and `/` written as JSON Pointer escapes them, and `%` as
 * a URI does, since a `$ref` is one and a lone `%` resolves to nothing.
 */
function tokenOf(segment: string | number): string {
    return String(segment).replaceAll('~', '~0').replaceAll('/', '~1').replaceAll('%', '%25');
}

/** Every node of a tree, the root first. */
function nodesOf(node: Node): Node[] {
    return [node, ...(node.children ?? []).flatMap(nodesOf)];
}

/** The keyword each dialect keeps its reusable schemas under. */
const HOLDER_OF: Readonly<Record<SchemaDialect, string>> = {
    '2020-12': '$defs',
    'draft-07': 'definitions',
};

/**
 * What a `$ref` of the document can point at: its root, every schema kept under `$defs` (or
 * `definitions` in draft-07), wherever it stands, and every `$anchor` named.
 */
export function referencesOf(document: SchemaDocument): string[] {
    const root = document.root;

    if (root === undefined) {
        return [];
    }

    const holder = HOLDER_OF[document.dialect];
    const members = nodesOf(root).filter(
        (node) => node.type === 'property' && node.parent?.parent?.children?.[0]?.value === holder,
    );
    // A member still without its value names no schema yet.
    const pointers = members
        .map((member) => member.children?.[1])
        .filter((value): value is Node => value !== undefined)
        .map((value) => `#/${getNodePath(value).map(tokenOf).join('/')}`);

    return ['#', ...pointers, ...anchorsOf(document, '$anchor')];
}

/** The anchors the document names with one keyword, each as the fragment that reaches it. */
export function anchorsOf(document: SchemaDocument, keyword: string): string[] {
    const root = document.root;

    if (root === undefined) {
        return [];
    }

    return nodesOf(root).flatMap((node) => {
        const value: unknown = node.children?.[1]?.value;

        return node.type === 'property' &&
            node.children?.[0]?.value === keyword &&
            typeof value === 'string'
            ? [`#${value}`]
            : [];
    });
}
