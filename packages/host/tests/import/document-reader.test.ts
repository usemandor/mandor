import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { startDocumentReader, type DocumentReader } from '../../src/import/document-reader.js';
import type { DocumentReadReply } from '../../src/import/serve-document-reads.js';

const SCRIPT = fileURLToPath(new URL('./fixtures/scripted-document-worker.mjs', import.meta.url));

/** Far past what a test waits: none of these documents is late. */
const LIMITS = { timeMs: 60_000, memoryMb: 32 };

function ask(reader: DocumentReader, name: string): Promise<DocumentReadReply> {
    const request = { source: { name, text: '' }, scope: 'workspace' } as const;

    return reader.ask(request, new AbortController().signal);
}

describe('one thread that reads documents', () => {
    it('answers one document after another until it is ended', async () => {
        const ended = vi.fn();
        const reader = startDocumentReader(SCRIPT, LIMITS, ended);
        const first = await ask(reader, 'a');

        await expect(ask(reader, 'b')).resolves.toMatchObject({
            kind: 'read',
            read: { name: first.kind === 'read' ? first.read.name : 'nobody' },
        });
        expect(ended).not.toHaveBeenCalled();

        await reader.end();
        expect(ended).toHaveBeenCalledOnce();
    });

    it('says that it ended, when nobody asked it to', async () => {
        const { promise: ended, resolve: end } = Promise.withResolvers<string>();
        const reader = startDocumentReader(SCRIPT, LIMITS, () => {
            end('ended');
        });

        await expect(ask(reader, 'breaks later')).resolves.toMatchObject({ kind: 'read' });
        await expect(ended).resolves.toBe('ended');
    });
});
