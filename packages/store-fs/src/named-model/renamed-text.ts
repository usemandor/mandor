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
 * What the file of a model that calls itself holds once it is renamed: its text changes with its
 * name, so the two are told as one model by this. Undefined for one that does not call itself.
 */
export function selfRenamedText(text: string, from: string, to: string): string | undefined {
    const read = parsedRead('', text, (input) => input);

    if (!read.ok) {
        return undefined;
    }

    const calls = callsTo(read.document, from);

    return calls.length === 0 ? undefined : textWithCallsRenamed(read.document, calls, from, to);
}
