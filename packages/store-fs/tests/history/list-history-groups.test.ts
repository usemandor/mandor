import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { historyDir, historyEntryFile, historyFileName } from '../../src/history/history-path.js';
import { historySpelling, listHistory, shapeHistory } from '../../src/history/list-history.js';
import { entryOf, idOf } from './history-entry-fixture.js';
import type * as readFileTextModule from '../../src/disk/read-file-text.js';

/** The files being read right now, and the most there have been. */
const reads = vi.hoisted(() => ({ now: 0, most: 0 }));

vi.mock('../../src/disk/read-file-text.js', async (original) => {
    const actual = await original<typeof readFileTextModule>();

    return {
        ...actual,
        readFileText: async (path: string) => {
            reads.now += 1;
            reads.most = Math.max(reads.most, reads.now);

            try {
                return await actual.readFileText(path);
            } finally {
                reads.now -= 1;
            }
        },
    };
});

const SENT = 30;
const NEWEST_FIRST = Array.from({ length: SENT }, (_, index) => idOf(SENT - index));

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-history-groups-'));
    await mkdir(historyDir(root, 'pagos'), { recursive: true });

    for (let n = 1; n <= SENT; n += 1) {
        const entry = entryOf(n);
        const file = historyEntryFile(root, 'pagos', historyFileName(entry.sentAt, entry.id));

        await writeFile(file, JSON.stringify(entry), 'utf8');
    }

    reads.most = 0;
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

describe('reading a long history', () => {
    it('holds a few files at once when shaping it, and keeps the order', async () => {
        await expect(shapeHistory(root, 'pagos', (entry) => entry.id)).resolves.toEqual(
            NEWEST_FIRST,
        );
        expect(reads.most).toBe(8);
    });

    it('holds a few files at once when listing it', async () => {
        const listed = await listHistory(root, 'pagos');

        expect(listed.entries.map((entry) => entry.id)).toEqual(NEWEST_FIRST);
        expect(reads.most).toBe(8);
    });

    it('holds a few files at once when looking for a word', async () => {
        const found = await historySpelling(root, 'pagos', [idOf(7)]);

        expect(found.map((entry) => entry.id)).toEqual([idOf(7)]);
        expect(reads.most).toBe(8);
    });
});
