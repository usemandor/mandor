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

import { boundaryAt, soleValueOf } from './json-tokens.js';
import { namePlaceAt } from './name-place.js';
import { isData, isSchemaAt, objectAt, refPathIn } from './schema-place.js';

const WRITING: ModificationOptions = {
    formattingOptions: { eol: '\n', insertSpaces: true, tabSize: 2 },
    getInsertionIndex: () => 0,
};

type Stretch = { from: number; to: number };

function spliced(text: string, { from, to }: Stretch, written: string): string {
    return `${text.slice(0, from)}${written}${text.slice(to)}`;
}

/** The schema written `true` or `false` the offset stands on: the whole text, or one inside. */
function booleanAt(root: Node | undefined, offset: number): Stretch | undefined {
    if (root === undefined) {
        return undefined;
    }

    // Outside every node the offset still means the whole document, when it is only a boolean.
    const node = findNodeAtOffset(root, offset, true) ?? root;

    if (node.type !== 'boolean' || !isSchemaAt(getNodePath(node))) {
        return undefined;
    }

    return { from: node.offset, to: node.offset + node.length };
}

/** A text that is no object nor list yet: its one loose value gives way, or it goes after. */
function looseValue(text: string, offset: number, reference: string): string {
    const at = boundaryAt(text, offset);

    return spliced(text, soleValueOf(text) ?? { from: at, to: at }, reference);
}

/** Whether a value is missing where the offset stands: after a colon, or inside a list. */
function awaitsValue(text: string, offset: number, path: JSONPath): boolean {
    const last = text.slice(0, offset).trimEnd().at(-1);
    const next = text.slice(offset).trimStart().at(0) ?? '';

    if (boundaryAt(text, offset) !== offset) {
        return false;
    }

    if (last === ':') {
        return ['', ',', '}'].includes(next);
    }

    const listed = typeof path.at(-1) === 'number';

    return listed && (last === '[' || last === ',') && [',', ']'].includes(next);
}

/** Whether a path is a value of what a discriminator maps to, which is a name alone. */
function isMapped(path: JSONPath): boolean {
    return path.at(-2) === 'mapping' && path.at(-3) === 'discriminator';
}

/** The reference as the value that is missing at the offset, when one is. */
function missingValue(text: string, offset: number, name: string): string | undefined {
    const { path } = getLocation(text, offset);

    if (!awaitsValue(text, offset, path)) {
        return undefined;
    }

    const at = { from: offset, to: offset };

    if (isMapped(path)) {
        return spliced(text, at, JSON.stringify(name));
    }

    return isData(path) ? undefined : spliced(text, at, `{ "$ref": ${JSON.stringify(name)} }`);
}

/** The reference written into an object or a list that is already there. */
function inside(text: string, root: Node, offset: number, name: string): string {
    if (root.type === 'array') {
        const at = boundaryAt(text, offset);

        return spliced(text, { from: at, to: at }, `{ "$ref": ${JSON.stringify(name)} }`);
    }

    const inner = findNodeAtOffset(root, offset) ?? root;
    const path = refPathIn(objectAt(root, inner, offset), name);

    return applyEdits(text, modify(text, path, name, WRITING));
}

/**
 * A schema text with a `$ref` to a name written where the offset says: over the name being
 * written, in place of a schema that is only `true`, `false` or a loose word, as the value that
 * is missing, or into the schema object around. No token is ever cut in two.
 */
export function withReferenceAt(text: string, offset: number, name: string): string {
    const reference = `{ "$ref": ${JSON.stringify(name)} }`;

    if (text.trim() === '') {
        return `{\n  "$ref": ${JSON.stringify(name)}\n}`;
    }

    const place = namePlaceAt(text, offset);

    if (place !== undefined) {
        return spliced(text, place, name);
    }

    const root = parseTree(text);
    const given = booleanAt(root, offset);

    if (given !== undefined) {
        return spliced(text, given, reference);
    }

    if (root === undefined || (root.type !== 'object' && root.type !== 'array')) {
        return looseValue(text, offset, reference);
    }

    return missingValue(text, offset, name) ?? inside(text, root, offset, name);
}
