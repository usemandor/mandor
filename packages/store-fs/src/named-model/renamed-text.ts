import { namedRefsIn, withRefRenamed } from '@mandor/validate';
import type { Document } from 'yaml';

import { documentTextWith } from '../disk/document-text.js';
import { parsedRead } from '../disk/read-document.js';
import { type SchemaText, schemaTextsOf } from './schema-texts.js';

/** The schemas of a file that call a model. */
export function callsTo(document: Document, name: string): SchemaText[] {
    return schemaTextsOf(document).filter(({ node }) => namedRefsIn(node.value).includes(name));
}

/** The text of a file once its `calls` to `from` call `to`, the rest as written. */
export function textWithCallsRenamed(
    document: Document,
    calls: readonly SchemaText[],
    from: string,
    to: string,
): string {
    for (const { node } of calls) {
        node.value = withRefRenamed(node.value, from, to);
    }

    return documentTextWith(document, {});
}

/**
 * What the file of a model that calls itself holds under another name: its text changes with its
 * name, so the two are told as one model by this. The file is read once, however many names are
 * asked. Undefined for one that does not call itself.
 */
export function selfRenaming(text: string, from: string): ((to: string) => string) | undefined {
    const read = parsedRead('', text, (input) => input);

    if (!read.ok) {
        return undefined;
    }

    const { document } = read;
    const calls = callsTo(document, from);
    const written = calls.map(({ node }) => ({ node, value: node.value }));

    if (calls.length === 0) {
        return undefined;
    }

    return (to) => {
        // Each name is asked over what the file says, not over the one asked before.
        for (const { node, value } of written) {
            node.value = value;
        }

        return textWithCallsRenamed(document, calls, from, to);
    };
}
