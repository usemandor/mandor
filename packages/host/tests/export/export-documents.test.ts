import type { FormatDocument, FormatFile } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { documentsIn, redactedTexts } from '../../src/export/export-documents.js';

function file(path: string, of: string, folder?: string): FormatFile {
    const document = { name: path };

    return folder === undefined ? { path, of, document } : { path, of, folder, document };
}

const FILES = [
    file('pagos/a.json', 'Pagos', 'pagos'),
    file('pagos/b.json', 'Pagos', 'pagos'),
    file('pagos_2/a.json', 'Pagos', 'pagos_2'),
    file('prod.json', 'Prod'),
];

function textOf(document: FormatDocument): string {
    return JSON.stringify(document);
}

describe('the documents of an export', () => {
    it('counts the files of a folder as one document, and two of a name as two', () => {
        const documents = documentsIn(FILES);

        expect(documents.map(({ name, files }) => [name, files.length])).toEqual([
            ['Pagos', 2],
            ['Pagos', 1],
            ['Prod', 1],
        ]);
    });

    it('turns each file into text only when it is asked for, and marks its document', async () => {
        const serialized: string[] = [];
        const marks: string[] = [];
        const texts = redactedTexts(
            documentsIn(FILES),
            {
                textOf: (document) => {
                    serialized.push(String(document['name']));

                    return textOf(document);
                },
                kept: [],
            },
            (index, state) => marks.push(`${String(index)} ${state}`),
        )[Symbol.asyncIterator]();

        await texts.next();

        expect(serialized).toEqual(['pagos/a.json']);
        expect(marks).toEqual(['0 running']);

        await texts.next();
        await texts.next();

        expect(marks).toEqual(['0 running', '0 done', '1 running']);
    });

    it('takes the secrets of the machine out of each document before it is text', async () => {
        const secret = 'sk-live-9f8e7d6c5b4a';
        const files = [
            {
                path: 'a.json',
                of: 'A',
                document: { token: secret },
            },
        ];
        const texts: string[] = [];

        for await (const { text } of redactedTexts(
            documentsIn(files),
            { textOf, kept: [secret] },
            () => undefined,
        )) {
            texts.push(text);
        }

        expect(texts).toHaveLength(1);
        expect(texts[0]).not.toContain(secret);
    });

    it('lets main answer others between two files', async () => {
        const files = Array.from({ length: 2000 }, (_, index) =>
            file(`${String(index)}.json`, 'A'),
        );
        let turns = 0;
        let over = false;
        let written = 0;

        const tick = (): void => {
            turns += 1;

            if (!over) {
                setImmediate(tick);
            }
        };

        setImmediate(tick);

        for await (const { text } of redactedTexts(
            documentsIn(files),
            { textOf, kept: [] },
            () => undefined,
        )) {
            written += Math.min(text.length, 1);
        }

        over = true;

        expect(written).toBe(2000);
        expect(turns).toBeGreaterThanOrEqual(2000);
    });
});
