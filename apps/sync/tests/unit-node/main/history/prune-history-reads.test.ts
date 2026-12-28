import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bodiesDir, historyFileName, readHistoryFiles } from '@mandor/store-fs';
import type * as StoreFs from '@mandor/store-fs';

import { historyEntryOf } from '../../../../src/main/history/history-entry-of.js';
import { DEFAULT_PRUNE_LIMITS } from '../../../../src/main/history/history-limits.js';
import { recordHistory } from '../../../../src/main/history/history-writer.js';
import { pruneHistory } from '../../../../src/main/history/prune-history.js';
import { idOf, sendOf } from './history-fixture.js';

vi.mock('@mandor/store-fs', async (importOriginal) => {
    const actual = await importOriginal<typeof StoreFs>();

    return { ...actual, readHistoryFiles: vi.fn(actual.readHistoryFiles) };
});

const NOW = new Date(Date.UTC(2026, 8, 1, 12));
const TIGHT = { ...DEFAULT_PRUNE_LIMITS, maxBodyBytes: 2500 };

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-history-reads-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function sentAt(n: number): Date {
    return new Date(NOW.getTime() - (10 - n) * 1000);
}

async function send(n: number): Promise<string> {
    await recordHistory(root, await historyEntryOf(root, sendOf(root, n, { sentAt: sentAt(n) })));

    return historyFileName(sentAt(n).toISOString(), idOf(n));
}

/** The bodies of another workspace, past the budget on their own. */
async function fillStore(): Promise<void> {
    await mkdir(bodiesDir(root), { recursive: true });
    await writeFile(join(bodiesDir(root), 'a'.repeat(64)), new Uint8Array(3000));
}

function opened(): string[] {
    return vi.mocked(readHistoryFiles).mock.calls.flatMap(([, , names]) => [...names]);
}

describe('pruning while the other workspaces fill the store', () => {
    /** Every send waits for the prune: a history of 500 must not be read again for each one. */
    it('opens only the sends it has not counted, and takes none out', async () => {
        await fillStore();

        const first = await send(1);

        expect(await pruneHistory(root, 'pagos', NOW, TIGHT)).toEqual([]);
        expect(opened()).toEqual([first]);

        vi.mocked(readHistoryFiles).mockClear();

        const second = await send(2);

        expect(await pruneHistory(root, 'pagos', NOW, TIGHT)).toEqual([]);
        expect(opened()).toEqual([second]);
    });
});
