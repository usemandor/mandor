import { setImmediate } from 'node:timers/promises';

import type { FormatDocument, FormatFile } from '@mandor/interop-core';
import type { ExportProgress } from '@mandor/ipc';
import { redactedDocument } from '@mandor/runner';

/** The files of an export that are one document, under the name it goes by. */
export type ExportDocument = { name: string | null; files: FormatFile[] };

/** How the text of a document is made: its format writes it, past the secrets of the machine. */
export type Serializing = {
    textOf: (document: FormatDocument) => string;
    kept: readonly string[];
};

export type DocumentState = ExportProgress['documents'][number]['state'];

/** The documents of an export, in the order their first file comes. */
export function documentsIn(files: readonly FormatFile[]): ExportDocument[] {
    const documents = new Map<string, ExportDocument>();

    for (const file of files) {
        const key = file.folder ?? file.path;
        const document = documents.get(key) ?? { name: file.of, files: [] };

        document.files.push(file);
        documents.set(key, document);
    }

    return [...documents.values()];
}

/**
 * The files as redacted text, one at a time: each loses its secrets while it is still data and
 * turns into text only when its turn comes to be written, and main answers whoever waits in between.
 */
export async function* redactedTexts(
    documents: readonly ExportDocument[],
    { textOf, kept }: Serializing,
    mark: (index: number, state: DocumentState) => void,
): AsyncIterable<{ path: string; text: string }> {
    for (const [index, { files }] of documents.entries()) {
        mark(index, 'running');

        for (const { path, document } of files) {
            yield { path, text: textOf(redactedDocument(document, kept)) };
            await setImmediate();
        }

        mark(index, 'done');
    }
}
