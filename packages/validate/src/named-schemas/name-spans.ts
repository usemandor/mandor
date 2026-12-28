import { findNodeAtLocation, parseTree } from 'jsonc-parser';

import { namesWritten } from './named-refs.js';

/** A name a schema text writes, and the stretch its value takes there, quotes included. */
export type NameSpan = { name: string; from: number; to: number };

/** Where a schema text writes the name of another, by offset: what an editor marks. */
export function namedRefSpans(text: string): NameSpan[] {
    const written = namesWritten(text);
    // Most schemas call nothing: their tree is never built.
    const root =
        written.length === 0 ? undefined : parseTree(text, [], { allowTrailingComma: true });

    if (root === undefined) {
        return [];
    }

    return written.flatMap(({ name, path }) => {
        const node = findNodeAtLocation(root, path);

        return node === undefined
            ? []
            : [{ name, from: node.offset, to: node.offset + node.length }];
    });
}
