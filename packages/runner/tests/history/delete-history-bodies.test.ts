import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { deleteHistory, historyElsewhere } from '@mandor/runner';
import type { HistoryEntry } from '@mandor/schema';
import { bodiesDir, bodyFile, historyDir, historyFileName } from '@mandor/store-fs';

const SHARED = 'a'.repeat(64);
const OWN = 'b'.repeat(64);

let root: string;

function idOf(n: number): string {
    return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

/** A send of `workspaceId` whose answer is the body named `ref`, as the history writes it. */
async function sentIn(workspaceId: string, n: number, ref: string): Promise<void> {
    const sentAt = `2026-09-01T00:00:0${String(n)}.000Z`;
    const entry: HistoryEntry = {
        id: idOf(n),
        workspaceId,
        itemPath: null,
        environmentId: null,
        sentAt,
        request: { method: 'GET', url: 'http://localhost/x', headers: [], body: null },
        outcome: {
            kind: 'response',
            response: {
                status: 200,
                statusText: 'OK',
                httpVersion: '1.1',
                headers: [],
                body: { kind: 'stored', ref, bytes: 100_000, contentType: 'text/plain' },
                sizes: { transferredBytes: 1, bodyBytes: 1, decoded: true },
                timings: {
                    dnsMs: 0,
                    connectMs: 0,
                    tlsMs: 0,
                    firstByteMs: 1,
                    totalMs: 2,
                    viaProxy: false,
                },
                redirects: [],
                cookies: [],
            },
        },
    };

    await mkdir(historyDir(root, workspaceId), { recursive: true });
    await writeFile(
        join(historyDir(root, workspaceId), historyFileName(sentAt, entry.id)),
        JSON.stringify(entry),
    );
}

async function bodies(): Promise<string[]> {
    return (await readdir(bodiesDir(root))).sort();
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-delete-history-'));
    await mkdir(bodiesDir(root), { recursive: true });
    await writeFile(bodyFile(root, SHARED), 'shared');
    await writeFile(bodyFile(root, OWN), 'own');
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('deleting sends of a workspace', () => {
    it('takes only the sends named, and the bodies only they name', async () => {
        await sentIn('payments', 1, OWN);
        await sentIn('payments', 2, SHARED);

        await deleteHistory(root, { workspaceId: 'payments', ids: [idOf(1)] });

        await expect(readdir(historyDir(root, 'payments'))).resolves.toHaveLength(1);
        expect(await bodies()).toEqual([SHARED]);
    });

    /** The store of bodies belongs to the origin: one file for every workspace that got it. */
    it('keeps a body another workspace of the origin names', async () => {
        await sentIn('payments', 1, SHARED);
        await sentIn('payments', 2, OWN);
        await sentIn('shipping', 3, SHARED);

        await deleteHistory(root, { workspaceId: 'payments', all: true });

        expect(await bodies()).toEqual([SHARED]);
    });

    it('asks every other workspace for the sends that name a body, and none of this one', async () => {
        await sentIn('payments', 1, SHARED);
        await sentIn('shipping', 2, SHARED);
        await sentIn('stock', 3, OWN);

        const found = await historyElsewhere(root, 'payments', [SHARED]);

        expect(found.map((entry) => entry.id)).toEqual([idOf(2)]);
    });
});
