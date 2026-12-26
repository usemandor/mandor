import { fileURLToPath } from 'node:url';

import { PICK_LIMITS } from '@mandor/store-fs';
import { describe, expect, it, vi } from 'vitest';

import { startDocumentReader, type DocumentReader } from '../../src/import/document-reader.js';
import type { DocumentReadReply } from '../../src/import/serve-document-reads.js';
import { holdMain } from '../support/hold-main.js';

const SCRIPT = fileURLToPath(new URL('./fixtures/scripted-document-worker.mjs', import.meta.url));

const MEMORY_MB = 32;

function ask(reader: DocumentReader, name: string): Promise<DocumentReadReply> {
    return reader.ask({
        request: { source: { name, text: '' }, scope: 'workspace', limits: PICK_LIMITS },
        // Far past what a test waits: none of these documents is late.
        timeMs: 60_000,
        signal: new AbortController().signal,
    });
}

function nameIn(answer: DocumentReadReply): string | undefined {
    return answer.kind === 'read' ? answer.read.name : undefined;
}

describe('one thread that reads documents', () => {
    it('answers one document after another until it is ended', async () => {
        const ended = vi.fn();
        const reader = startDocumentReader(SCRIPT, MEMORY_MB, ended);
        const first = await ask(reader, 'a');

        await expect(ask(reader, 'b')).resolves.toMatchObject({
            kind: 'read',
            read: { name: nameIn(first) },
        });
        expect(ended).not.toHaveBeenCalled();

        await reader.end();
        expect(ended).toHaveBeenCalledOnce();
    });

    /** V8 adds room for what was just made, so the ceiling is a little above what was asked. */
    it('holds its thread to the memory it was given', async () => {
        const reader = startDocumentReader(SCRIPT, MEMORY_MB, () => undefined);
        const mebibytes = Number(nameIn(await ask(reader, 'ceiling')));

        await reader.end();

        expect(mebibytes).toBeGreaterThanOrEqual(MEMORY_MB);
        expect(mebibytes).toBeLessThan(5 * MEMORY_MB);
    });

    it.each(['leaves', 'breaks later'])(
        'keeps what a thread that %s said, though its end is heard first',
        async (name) => {
            const answer = ask(
                startDocumentReader(SCRIPT, MEMORY_MB, () => undefined),
                name,
            );

            holdMain();

            await expect(answer).resolves.toMatchObject({ kind: 'read' });
        },
    );

    it('says that it ended, when nobody asked it to', async () => {
        const { promise: ended, resolve: end } = Promise.withResolvers<string>();
        const reader = startDocumentReader(SCRIPT, MEMORY_MB, () => {
            end('ended');
        });

        await expect(ask(reader, 'breaks later')).resolves.toMatchObject({ kind: 'read' });

        const tell = new BroadcastChannel('scripted-document-worker');

        tell.postMessage('break');
        await expect(ended).resolves.toBe('ended');
        tell.close();
    });
});
