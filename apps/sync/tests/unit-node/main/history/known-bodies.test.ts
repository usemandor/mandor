import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { historyEntryFile, historyFileNames } from '@mandor/store-fs';

import { historyEntryOf } from '../../../../src/main/history/history-entry-of.js';
import { recordHistory } from '../../../../src/main/history/history-writer.js';
import { bodiesFit } from '../../../../src/main/history/known-bodies.js';
import { responseOf, sendOf } from './history-fixture.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-known-bodies-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

/** The n-th send, whose response names a stored body of 1000 bytes. */
async function send(n: number, ref = String(n)): Promise<void> {
    const body = {
        kind: 'stored' as const,
        ref: ref.repeat(64),
        bytes: 1000,
        contentType: 'text/plain',
    };

    await recordHistory(
        root,
        await historyEntryOf(root, sendOf(root, n, { response: responseOf(body) })),
    );
}

async function fit(budget: number): Promise<boolean> {
    return bodiesFit(root, 'pagos', await historyFileNames(root, 'pagos'), budget);
}

describe('whether the bodies of a workspace fit', () => {
    it('counts a body several sends name once, and each new send as it comes', async () => {
        await send(1, '1');
        await send(2, '1');

        expect(await fit(1000)).toBe(true);

        await send(3);

        expect(await fit(1999)).toBe(false);
        expect(await fit(2000)).toBe(true);
    });

    /** Deleted from outside the app: what is gone must not go on weighing. */
    it('stops counting a send whose file is gone', async () => {
        await send(1);
        await send(2);

        expect(await fit(1000)).toBe(false);

        const [first = ''] = await historyFileNames(root, 'pagos');

        await rm(historyEntryFile(root, 'pagos', first));

        expect(await fit(1000)).toBe(true);
    });
});
