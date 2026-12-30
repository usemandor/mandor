import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { AppHandlerContext } from '@mandor/host';
import { closeRepo, noScripts, openRepo, silentNotices, spyWindow } from '@mandor/host/testing';
import { CHANNELS } from '@mandor/ipc';
import { historyEntryFile, historyFileName, historyFileNames } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { historyEntryOf } from '../../../../src/main/history/history-entry-of.js';
import {
    createHistoryRetention,
    type HistoryRetention,
} from '../../../../src/main/history/history-retention.js';
import {
    createHistorySweep,
    type HistorySweep,
} from '../../../../src/main/history/history-sweep.js';
import { recordHistory } from '../../../../src/main/history/history-writer.js';
import { idOf, sendOf } from './history-fixture.js';

let root: string;
let retention: HistoryRetention;
let sweep: HistorySweep;
let window: ReturnType<typeof spyWindow>;
let warnings: string[];

function keep(maxEntries: number): void {
    retention.choose({ maxAgeDays: 36500, maxBodyMb: 1024, maxEntries });
}

async function sent(workspaceId: string, n: number): Promise<void> {
    const entry = await historyEntryOf(root, sendOf(root, n));

    await recordHistory(root, { ...entry, workspaceId });
}

async function kept(workspaceId: string): Promise<number> {
    return (await historyFileNames(root, workspaceId)).length;
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-history-sweep-'));
    window = spyWindow();
    warnings = [];

    const context: AppHandlerContext = {
        userDataDir: root,
        ...noScripts(),
        window: { ...window, isMaximized: () => false, on: () => undefined },
        logger: {
            log: (_level, message) => {
                warnings.push(message);
            },
            flush: () => Promise.resolve(),
        },
        notices: silentNotices(),
    };

    retention = createHistoryRetention();
    sweep = createHistorySweep(context, retention);
    openRepo(root);
});

afterEach(async () => {
    closeRepo();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('holding the open origin to the limits of the history', () => {
    it('prunes every workspace and tells the window what left each', async () => {
        await sent('cobros', 1);
        await sent('cobros', 2);
        await sent('pagos', 3);
        await sent('pagos', 4);
        keep(1);

        await sweep();

        expect([await kept('cobros'), await kept('pagos')]).toEqual([1, 1]);
        expect(window.sent).toHaveLength(2);
        expect(window.sent).toEqual(
            expect.arrayContaining([
                [CHANNELS.historyPruned, { workspaceId: 'cobros', removed: [idOf(1)] }],
                [CHANNELS.historyPruned, { workspaceId: 'pagos', removed: [idOf(3)] }],
            ]),
        );
    });

    it('tells nothing of a workspace that was already within them', async () => {
        await sent('pagos', 1);
        keep(1);

        await sweep();

        expect(window.sent).toEqual([]);
    });

    it('applies the newest limits when another choice arrives while it sweeps', async () => {
        await sent('pagos', 1);
        await sent('pagos', 2);
        await sent('pagos', 3);
        keep(1);

        const first = sweep();

        keep(2);
        await Promise.all([first, sweep()]);

        expect(await kept('pagos')).toBe(2);
        expect(window.sent).toHaveLength(1);
    });

    it('touches nothing while no origin is open', async () => {
        await sent('pagos', 1);
        await sent('pagos', 2);
        keep(1);
        closeRepo();

        await sweep();

        expect(await kept('pagos')).toBe(2);
    });

    it('carries on past a workspace it cannot prune, and says so', async () => {
        const oldest = await historyEntryOf(root, sendOf(root, 1));
        const name = historyFileName(oldest.sentAt, oldest.id);

        // A folder wearing the name of an entry is one no removal takes.
        await mkdir(historyEntryFile(root, 'cobros', name), { recursive: true });
        await sent('cobros', 2);
        await sent('pagos', 3);
        await sent('pagos', 4);
        keep(1);

        await sweep();

        expect(await kept('pagos')).toBe(1);
        expect(warnings).toHaveLength(1);
    });
});
