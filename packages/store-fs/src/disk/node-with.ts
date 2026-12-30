import { isDeepStrictEqual } from 'node:util';

import {
    type Document,
    isMap,
    isNode,
    isScalar,
    isSeq,
    type Node,
    type Pair,
    type Scalar,
} from 'yaml';

import { isBlankText } from './blank-text.js';
import { rowSources } from './row-sources.js';

/** What a node says, as plain data. */
function saidBy(document: Document, node: unknown): unknown {
    return isNode(node) ? node.toJS(document) : node;
}

/**
 * A header of a response an earlier release wrote as `[name, value]` says what the row of those
 * two says: it stays as written until somebody changes it.
 */
function asRow(said: unknown): unknown {
    const pair = Array.isArray(said) && said.length === 2 ? (said as unknown[]) : [];
    const [name, value] = pair;

    return typeof name === 'string' && typeof value === 'string' ? { name, value } : said;
}

function saysTheSame(said: unknown, asked: unknown): boolean {
    return isDeepStrictEqual(said, asked) || isDeepStrictEqual(asRow(said), asked);
}

/**
 * The node that says what `wanted` says, keeping as much of `old` as it can: a part that says the
 * same stays the very node it was, with its comments and its quotes, and inside a list or a map
 * only what changed is written. A list or a map that was empty has no style worth keeping.
 */
export function nodeWith(document: Document, old: unknown, wanted: unknown): unknown {
    if (!isNode(old) || !isNode(wanted)) {
        return wanted;
    }

    if (saysTheSame(saidBy(document, old), saidBy(document, wanted))) {
        return old;
    }

    if (isScalar(old) && isScalar(wanted)) {
        return scalarWith(old, wanted.value);
    }

    return collectionWith(document, old, wanted);
}

function collectionWith(document: Document, old: Node, wanted: Node): Node {
    if (isMap(old) && isMap(wanted) && old.items.length > 0) {
        old.items = pairsWith(document, old.items, wanted.items);

        return old;
    }

    if (isSeq(old) && isSeq(wanted) && old.items.length > 0) {
        old.items = rowsWith(document, old.items, wanted.items);

        return old;
    }

    return wanted;
}

/**
 * A set over a scalar keeps its node, and the node keeps its style. A text with nothing visible
 * is written in quotes, so those quotes say nothing about the value that replaces it: without
 * this, a field born empty would stay quoted for good. Quotes a person chose for a real value
 * stay.
 */
function scalarWith(old: Scalar, value: unknown): Scalar {
    if (isBlankText(old.value)) {
        delete old.type;
    }

    old.value = value;

    return old;
}

function keyOf(pair: Pair): string {
    return String(isScalar(pair.key) ? pair.key.value : pair.key);
}

/** The pairs of a map in the order it had, with the new ones after them. */
function pairsWith(document: Document, old: Pair[], wanted: Pair[]): Pair[] {
    const asked = new Map(wanted.map((pair) => [keyOf(pair), pair]));
    const kept = old.filter((pair) => asked.has(keyOf(pair)));
    const had = new Set(kept.map(keyOf));

    for (const pair of kept) {
        pair.value = nodeWith(document, pair.value, asked.get(keyOf(pair))?.value);
    }

    return [...kept, ...wanted.filter((pair) => !had.has(keyOf(pair)))];
}

/** The rows asked for, each written over the old row it comes from: see `rowSources`. */
function rowsWith(document: Document, old: unknown[], wanted: unknown[]): unknown[] {
    const said = (rows: unknown[]): unknown[] => rows.map((row) => saidBy(document, row));
    const sources = rowSources(said(old).map(asRow), said(wanted));

    return wanted.map((row, index) => {
        const source = sources[index];

        return nodeWith(document, source === undefined ? undefined : old[source], row);
    });
}
