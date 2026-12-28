import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MessageChannel } from 'node:worker_threads';

import { FormatInputError, type InteropFormat } from '@mandor/interop-core';
import { PICK_LIMITS } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    answerDocument,
    serveDocumentReads,
    type DocumentSource,
} from '../../src/import/serve-document-reads.js';
import { fixtureFormat, fixtureText } from '../interop/fixture-format.js';

const format: InteropFormat = { ...fixtureFormat, marks: ['"resources"'] };

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-document-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

function refusing(error: Error): InteropFormat {
    return {
        ...format,
        load: async () => ({
            ...(await format.load()),
            read: () => Promise.reject(error),
        }),
    };
}

function answer(source: DocumentSource, listed: InteropFormat = format, limits = PICK_LIMITS) {
    return answerDocument([listed], { source, scope: 'workspace', limits });
}

async function inFolder(text: string): Promise<DocumentSource> {
    const absolute = join(dir, 'a.json');

    await writeFile(absolute, text, 'utf8');

    return { files: [{ path: 'api/a.json', absolute, bytes: text.length, chosen: false }] };
}

describe('the worker side of one document', () => {
    it('opens the files and reads them with the format that recognizes them', async () => {
        await expect(answer(await inFolder(fixtureText('pasarela-3')))).resolves.toMatchObject({
            kind: 'read',
            format: 'fixture',
        });
        await expect(
            answer({ name: 'p.json', text: fixtureText('pasarela-3') }),
        ).resolves.toMatchObject({ kind: 'read' });
    });

    it('measures a file as it opens it, against the limits it was asked with', async () => {
        const source = await inFolder(fixtureText('pasarela-3'));

        await expect(answer(source, format, { ...PICK_LIMITS, fileBytes: 3 })).resolves.toEqual({
            kind: 'unreadable',
            problem: { code: 'too-big', limit: 3 },
        });
        await expect(answer(source, format, { ...PICK_LIMITS, totalBytes: 2 })).resolves.toEqual({
            kind: 'unreadable',
            problem: { code: 'too-big', limit: 2 },
        });
    });

    it('says nothing of a well written text that is of nobody', async () => {
        await expect(answer({ name: 'a.json', text: '{"a":1}' })).resolves.toEqual({
            kind: 'unknown',
        });
    });

    it('says where a chosen text breaks, and whether it was cut short', async () => {
        await expect(answer({ name: 'a.json', text: '{"a": 1,\n"b": ]}' })).resolves.toEqual({
            kind: 'unreadable',
            problem: { code: 'broken', syntax: 'json', line: 2 },
        });
        await expect(answer({ name: 'a.json', text: '{"a": 1' })).resolves.toMatchObject({
            problem: { code: 'cut' },
        });
    });

    it('tells a broken file of a folder only when a mark is near its top', async () => {
        // A format that marks its documents and does not recognize a broken one.
        const shy = { ...format, sniff: () => false };
        const marked = await inFolder('{"resources": [');

        await expect(answer(marked, shy)).resolves.toMatchObject({ problem: { code: 'cut' } });
        await expect(answer(await inFolder('{"a": '), shy)).resolves.toEqual({ kind: 'unknown' });

        const low = await inFolder(`{"a": "${' '.repeat(4096)}", "resources": [`);

        await expect(answer(low, shy)).resolves.toEqual({ kind: 'unknown' });
    });

    it('keeps the refusal of the format, under its name', async () => {
        const source = await inFolder(fixtureText('pasarela-3'));

        await expect(
            answer(source, refusing(new FormatInputError(['no version']))),
        ).resolves.toEqual({
            kind: 'unreadable',
            problem: { code: 'refused', format: 'Fixture', detail: 'no version' },
        });
    });

    it('says a broken text its format refused by the line it breaks at', async () => {
        const loose = { ...refusing(new FormatInputError(['x'])), sniff: () => true };

        await expect(answer({ name: 'a.json', text: '{"a"' }, loose)).resolves.toMatchObject({
            problem: { code: 'cut', line: 1 },
        });
    });

    it('sends where an unexpected fault was thrown, for the log', async () => {
        const source = { name: 'a.json', text: fixtureText('pasarela-3') };
        const reply = await answer(source, refusing(new TypeError('secret')));

        expect(reply).toMatchObject({ problem: { code: 'failed', detail: 'TypeError' } });
        expect(reply.fault).toContain('TypeError');
        expect(reply.fault).not.toContain('secret');
    });

    it('says a file that is gone as missing', async () => {
        const source = await inFolder('{}');

        await rm(join(dir, 'a.json'));

        await expect(answer(source)).resolves.toMatchObject({ problem: { code: 'missing' } });
    });

    it('answers each document asked through its port', async () => {
        const { port1, port2 } = new MessageChannel();
        const replies: unknown[] = [];

        serveDocumentReads([format], port2);
        serveDocumentReads([format], undefined);

        const second = new Promise<void>((resolve) => {
            port1.on('message', (reply) => {
                replies.push(reply);

                if (replies.length === 2) {
                    resolve();
                }
            });
        });

        port1.postMessage({ source: { name: 'a.json', text: '{}' }, scope: 'workspace' });
        port1.postMessage({ source: { name: 'b.json', text: '{}' }, scope: 'workspace' });
        await second;
        port1.close();

        expect(replies).toEqual([{ kind: 'unknown' }, { kind: 'unknown' }]);
    });
});
