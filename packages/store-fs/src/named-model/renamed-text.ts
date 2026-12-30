import { namedRefsIn, withRefRenamed } from '@mandor/validate';
import type { Document } from 'yaml';

import { documentTextWith } from '../disk/document-text.js';
import { parsedRead } from '../disk/read-document.js';
import { claimFollowed } from './claim-followed.js';
import { type SchemaText, schemaTextsOf } from './schema-texts.js';

/** The schemas of a file that call any of those models. */
export function callsTo(document: Document, names: readonly string[]): SchemaText[] {
    const wanted = new Set(names);

    return schemaTextsOf(document).filter(({ node }) =>
        namedRefsIn(node.value).some((name) => wanted.has(name)),
    );
}

/** A file as it was read, by its path from the repo, with its schemas that call a model. */
type Calling = { path: string; text: string; document: Document; calls: readonly SchemaText[] };

/**
 * The text of a file once its `calls` to `from` call `to`, and the claim of an import with them;
 * the rest as written.
 */
export function textWithCallsRenamed(calling: Calling, from: string, to: string): string {
    const { document, calls } = calling;

    for (const { node } of calls) {
        node.value = withRefRenamed(node.value, from, to);
    }

    return claimFollowed(calling, documentTextWith(document, {}));
}

/**
 * What the file of a model that calls itself holds under another name: its text changes with its
 * name, so the two are told as one model by this. The file is read once, however many names are
 * asked. Undefined for one that does not call itself.
 */
export function selfRenaming(
    { path, text }: { path: string; text: string },
    from: string,
): ((to: string) => string) | undefined {
    const read = parsedRead(path, text, (input) => input);

    if (!read.ok) {
        return undefined;
    }

    const { document } = read;
    const calls = callsTo(document, [from]);
    const written = calls.map(({ node }) => ({ node, value: node.value }));

    if (calls.length === 0) {
        return undefined;
    }

    return (to) => {
        // Each name is asked over what the file says, not over the one asked before.
        for (const { node, value } of written) {
            node.value = value;
        }

        return textWithCallsRenamed({ path, text, document, calls }, from, to);
    };
}
