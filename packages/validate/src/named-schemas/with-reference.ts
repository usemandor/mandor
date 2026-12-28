import {
    applyEdits,
    findNodeAtOffset,
    getLocation,
    getNodePath,
    modify,
    parseTree,
    type JSONPath,
    type ModificationOptions,
    type Node,
} from 'jsonc-parser';

import { namePlaceAt } from './name-place.js';

/** The keywords whose object holds schemas by name and is not a schema itself. */
const MAPS = new Set([
    '$defs',
    'definitions',
    'dependentSchemas',
    'patternProperties',
    'properties',
]);

const WRITING: ModificationOptions = {
    formattingOptions: { eol: '\n', insertSpaces: true, tabSize: 2 },
    getInsertionIndex: () => 0,
};

function spliced(text: string, from: number, to: number, written: string): string {
    return `${text.slice(0, from)}${written}${text.slice(to)}`;
}

/** Whether a value is missing where the offset stands: after a colon, or inside a list. */
function awaitsValue(text: string, offset: number): boolean {
    const last = text.slice(0, offset).trimEnd().at(-1);
    const next = text.slice(offset).trimStart().at(0) ?? '';

    if (last === ':') {
        return ['', ',', '}'].includes(next);
    }

    const listed = typeof getLocation(text, offset).path.at(-1) === 'number';

    return listed && (last === '[' || last === ',') && [',', ']'].includes(next);
}

/** The object the offset stands inside, the innermost one; the whole document from outside. */
function objectAt(root: Node, offset: number): Node {
    let node = findNodeAtOffset(root, offset) ?? root;

    while (node.parent !== undefined && (node.type !== 'object' || node.offset === offset)) {
        node = node.parent;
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
function pathIn(object: Node, name: string): JSONPath {
    const path = getNodePath(object);
    const named = MAPS.has(String(path.at(-1))) && !MAPS.has(String(path.at(-2)));

    return named ? [...path, fieldFor(object, name), '$ref'] : [...path, '$ref'];
}

/**
 * A schema text with a `$ref` to a name written where the offset says: over the name being
 * written, as the value that is missing, or into the object around. Nothing else of the text
 * is taken away.
 */
export function withReferenceAt(text: string, offset: number, name: string): string {
    const reference = `{ "$ref": ${JSON.stringify(name)} }`;
    const place = namePlaceAt(text, offset);
    const root = parseTree(text);

    if (text.trim() === '') {
        return `{\n  "$ref": ${JSON.stringify(name)}\n}`;
    }

    if (place !== undefined) {
        return spliced(text, place.from, place.to, name);
    }

    if (root?.type !== 'object' || awaitsValue(text, offset)) {
        return spliced(text, offset, offset, reference);
    }

    return applyEdits(text, modify(text, pathIn(objectAt(root, offset), name), name, WRITING));
}
