import type { Document, ToStringOptions } from 'yaml';

import { withAliasesWrittenOut } from './aliases-written-out.js';
import { quoteBlankTexts } from './blank-text.js';
import { nodeWith } from './node-with.js';

/**
 * No wrapping, two spaces. A wrapped value turns one edited field into a multi-line diff. A text in
 * double quotes stays on its line, breaks written as `\n`: broken over several, the library loses
 * spaces and line breaks of texts that have lines of nothing but those.
 */
const STRINGIFY: ToStringOptions = {
    lineWidth: 0,
    indent: 2,
    doubleQuotedMinMultiLineLength: Number.MAX_SAFE_INTEGER,
};

/**
 * The text a document has once `changes` are in it. Changes go into the loaded tree instead of
 * re-serializing the plain object, which is what keeps comments, key order and the keys this
 * app does not understand but the other one wrote.
 *
 * A change worth `undefined` takes the key out. That is the only way a merge can say «this
 * field is gone»: leaving it out of the changes means «do not touch it», which is what protects
 * the keys of the other app.
 */
export function documentTextWith(document: Document, changes: Record<string, unknown>): string {
    withAliasesWrittenOut(document, () => {
        for (const [key, value] of Object.entries(changes)) {
            writeKey(document, key, value);
        }
    });

    quoteBlankTexts(document);

    return document.toString(STRINGIFY);
}

function writeKey(document: Document, key: string, value: unknown): void {
    if (value === undefined) {
        document.delete(key);

        return;
    }

    const wanted = document.createNode(value, { aliasDuplicateObjects: false });

    document.set(key, nodeWith(document, document.get(key, true), wanted));
}
