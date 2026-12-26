import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { collectionStore } from '../src/collection-store.js';
import { followCollection } from '../src/lib/follow-collection.js';
import { TWO_FOLDERS } from './support/two-folders.js';

const WORKSPACE = 'events';
const BOTH = ['pedidos', 'envios'];

/** Main, taking `readTime` to answer each read; answers what each one kept. */
function slowMain(readTime: number): string[][] {
    const asked: string[][] = [];

    vi.spyOn(bridge.collections, 'part').mockImplementation(({ kept }) => {
        asked.push(kept);

        return new Promise((resolve) => {
            // timing-policy: the clock is fake; it says how long main takes to read.
            setTimeout(() => {
                resolve(success({ standing: BOTH, nodes: [] }));
            }, readTime);
        });
    });

    return asked;
}

async function pass(time: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(time);
}

beforeEach(() => {
    vi.useFakeTimers();
    shellStore.setState({ activeWorkspaceId: WORKSPACE });
    collectionStore.getState().setNodes(TWO_FOLDERS, WORKSPACE);
});

afterEach(async () => {
    await vi.runAllTimersAsync();
    vi.useRealTimers();
    vi.restoreAllMocks();
    collectionStore.getState().reset();
    shellStore.getState().reset();
});

describe('followCollection', () => {
    it('reads the first change at once', async () => {
        const asked = slowMain(200);

        followCollection(WORKSPACE, ['pedidos']);
        await pass(0);

        expect(asked).toEqual([['envios']]);
    });

    it('brings together what changes while it reads, and for as long again', async () => {
        const asked = slowMain(200);

        followCollection(WORKSPACE, ['pedidos']);
        await pass(100);
        followCollection(WORKSPACE, ['envios']);
        await pass(200);
        followCollection(WORKSPACE, ['pedidos/pedido-creado']);
        await pass(99);

        expect(asked).toHaveLength(1);

        await pass(1);

        expect(asked).toEqual([['envios'], []]);
    });

    it('reads at once again once it has rested with nothing new', async () => {
        const asked = slowMain(200);

        followCollection(WORKSPACE, ['pedidos']);
        await pass(400);
        followCollection(WORKSPACE, ['envios']);
        await pass(0);

        expect(asked).toEqual([['envios'], ['pedidos']]);
    });

    it('never rests longer than a second, however long the read took', async () => {
        const asked = slowMain(5_000);

        followCollection(WORKSPACE, ['pedidos']);
        followCollection(WORKSPACE, ['envios']);
        await pass(5_999);

        expect(asked).toHaveLength(1);

        await pass(1);

        expect(asked).toHaveLength(2);
    });

    it('drops what waited for a workspace the window has left', async () => {
        const asked = slowMain(200);

        followCollection(WORKSPACE, ['pedidos']);
        followCollection(WORKSPACE, ['envios']);
        await pass(300);
        shellStore.setState({ activeWorkspaceId: 'other' });
        await pass(1_000);

        expect(asked).toHaveLength(1);
    });

    it('goes on reading after a read that failed', async () => {
        const part = vi
            .spyOn(bridge.collections, 'part')
            .mockRejectedValueOnce(new Error('main went away'))
            .mockResolvedValue(success({ standing: BOTH, nodes: [] }));
        const reported = vi.spyOn(bridge.log, 'write');

        followCollection(WORKSPACE, ['pedidos']);
        await pass(10);
        followCollection(WORKSPACE, ['envios']);
        await pass(10);

        expect(part).toHaveBeenCalledTimes(2);
        expect(reported).toHaveBeenCalled();
    });
});
