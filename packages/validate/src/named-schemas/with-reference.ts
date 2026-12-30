import {
    applyEdits,
    findNodeAtLocation,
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

/** A text with the reference written in, and where the caret goes: right after it. */
export type WrittenReference = { text: string; caret: number };

function spliced(text: string, { from, to }: Stretch, written: string): string {
    return `${text.slice(0, from)}${written}${text.slice(to)}`;
}

/** `spliced` with a quoted name among what is written: the caret goes after its closing quote. */
function quoting(text: string, at: Stretch, written: string): WrittenReference {
    return { text: spliced(text, at, written), caret: at.from + written.lastIndexOf('"') + 1 };
}

/** The name written over the one being typed; the caret goes after the quote that closes it. */
function renamed(text: string, place: Stretch, name: string): WrittenReference {
    const closing = Number(text.charAt(place.to) === '"');

    return { text: spliced(text, place, name), caret: place.from + name.length + closing };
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
function looseValue(text: string, offset: number, reference: string): WrittenReference {
    const at = boundaryAt(text, offset);

    return quoting(text, soleValueOf(text) ?? { from: at, to: at }, reference);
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
function missingValue(text: string, offset: number, name: string): WrittenReference | undefined {
    const { path } = getLocation(text, offset);

    if (!awaitsValue(text, offset, path)) {
        return undefined;
    }

    const at = { from: offset, to: offset };

    if (isMapped(path)) {
        return quoting(text, at, JSON.stringify(name));
    }

    return isData(path) ? undefined : quoting(text, at, `{ "$ref": ${JSON.stringify(name)} }`);
}

/** Where the value at `path` ends: the edit that wrote it leaves it there to be found. */
function endOfValue(text: string, path: JSONPath): number {
    const found = [parseTree(text)]
        .filter((tree) => tree !== undefined)
        .map((tree) => findNodeAtLocation(tree, path))
        .filter((node) => node !== undefined);

    return found.reduce((_, { offset, length }) => offset + length, 0);
}

/** The reference written into an object or a list that is already there. */
function inside(text: string, root: Node, offset: number, name: string): WrittenReference {
    if (root.type === 'array') {
        const at = boundaryAt(text, offset);

        return quoting(text, { from: at, to: at }, `{ "$ref": ${JSON.stringify(name)} }`);
    }

    const inner = findNodeAtOffset(root, offset) ?? root;
    const object = objectAt(inner, offset);

    // A key written twice leads a path to the first of them: nothing is written rather than there.
    if (findNodeAtLocation(root, getNodePath(object))?.offset !== object.offset) {
        return { text, caret: offset };
    }

    const path = refPathIn(object, name);
    const next = applyEdits(text, modify(text, path, name, WRITING));

    return { text: next, caret: endOfValue(next, path) };
}

/**
 * A schema text with a `$ref` to a name written where the offset says: over the name being
 * written, in place of a schema that is only `true`, `false` or a loose word, as the value that
 * is missing, or into the schema object around. No token is ever cut in two.
 */
export function withReferenceAt(text: string, offset: number, name: string): WrittenReference {
    const reference = `{ "$ref": ${JSON.stringify(name)} }`;

    if (text.trim() === '') {
        const block = `{\n  "$ref": ${JSON.stringify(name)}\n}`;

        return quoting(text, { from: 0, to: text.length }, block);
    }

    const place = namePlaceAt(text, offset);

    if (place !== undefined) {
        return renamed(text, place, name);
    }

    const root = parseTree(text);
    const given = booleanAt(root, offset);

    if (given !== undefined) {
        return quoting(text, given, reference);
    }

    if (root === undefined || (root.type !== 'object' && root.type !== 'array')) {
        return looseValue(text, offset, reference);
    }

    return missingValue(text, offset, name) ?? inside(text, root, offset, name);
}
