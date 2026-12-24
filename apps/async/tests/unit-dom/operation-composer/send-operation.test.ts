import { beforeEach, describe, expect, it, vi } from 'vitest';

import { liveOperationsStore } from '../../../src/renderer/operation-composer/live-operations-store.js';
import { sendOperation } from '../../../src/renderer/operation-composer/send-operation.js';
import type { OutboundPort } from '../../../src/renderer/outbound/outbound-port.js';
import { registerOutboundPort } from '../../../src/renderer/outbound/outbound-registry.js';

const BLOCK = { operationName: 'Tick', query: 'subscription Tick { tick }', variables: '' };

function portAnswering(started: boolean): { port: OutboundPort; start: ReturnType<typeof vi.fn> } {
    const start = vi.fn().mockResolvedValue(started);

    return {
        port: {
            createTarget: () => Promise.resolve(null),
            open: () => undefined,
            send: () => Promise.resolve(),
            startOperation: start,
            subscribe: () => () => undefined,
            targets: () => [],
        },
        start,
    };
}

beforeEach(() => {
    liveOperationsStore.getState().reset();
});

describe('sending an operation', () => {
    it('starts it with a fresh id and keeps it on the list of the live ones', async () => {
        const { port, start } = portAnswering(true);
        const release = registerOutboundPort(port);

        expect(
            await sendOperation('alpha', { block: BLOCK, itemPath: 'ops/tick', name: 'Tick' }),
        ).toBe(true);

        const live = liveOperationsStore.getState().byConnection['alpha'] ?? [];

        expect(live).toHaveLength(1);
        expect(start).toHaveBeenCalledWith('alpha', {
            block: BLOCK,
            itemPath: 'ops/tick',
            operationId: live[0]?.operationId,
            origin: 'Tick',
        });

        release();
    });

    it('sends the same item twice as two operations', async () => {
        const { port } = portAnswering(true);
        const release = registerOutboundPort(port);

        await sendOperation('alpha', { block: BLOCK, itemPath: null, name: null });
        await sendOperation('alpha', { block: BLOCK, itemPath: null, name: null });

        const ids = (liveOperationsStore.getState().byConnection['alpha'] ?? []).map(
            (each) => each.operationId,
        );

        expect(new Set(ids).size).toBe(2);

        release();
    });

    it('names what was typed after its operation, when the document names one', async () => {
        const { port } = portAnswering(true);
        const release = registerOutboundPort(port);

        await sendOperation('alpha', { block: BLOCK, itemPath: null, name: null });

        expect(liveOperationsStore.getState().byConnection['alpha']?.[0]?.name).toBe('Tick');

        release();
    });

    it('names what was typed after the operation its document runs, though nobody chose one', async () => {
        const { port, start } = portAnswering(true);
        const release = registerOutboundPort(port);
        const typed = { query: 'subscription Counting { count }', variables: '' };

        await sendOperation('alpha', { block: typed, itemPath: null, name: null });

        expect(liveOperationsStore.getState().byConnection['alpha']?.[0]?.name).toBe('Counting');
        expect(start).toHaveBeenCalledWith(
            'alpha',
            expect.objectContaining({ origin: 'Counting' }),
        );

        release();
    });

    it('leaves what was typed anonymous when its operation has no name', async () => {
        const { port } = portAnswering(true);
        const release = registerOutboundPort(port);

        await sendOperation('alpha', {
            block: { query: '{ hello }', variables: '' },
            itemPath: null,
            name: null,
        });

        expect(liveOperationsStore.getState().byConnection['alpha']?.[0]?.name).toBeNull();

        release();
    });

    it('names an operation of the collection after the item, before its document', async () => {
        const { port } = portAnswering(true);
        const release = registerOutboundPort(port);

        await sendOperation('alpha', { block: BLOCK, itemPath: 'ops/tick', name: 'Contar' });

        expect(liveOperationsStore.getState().byConnection['alpha']?.[0]?.name).toBe('Contar');

        release();
    });

    it('takes the operation back off the list when it did not start', async () => {
        const { port } = portAnswering(false);
        const release = registerOutboundPort(port);

        expect(await sendOperation('alpha', { block: BLOCK, itemPath: null, name: null })).toBe(
            false,
        );
        expect(liveOperationsStore.getState().byConnection['alpha']).toEqual([]);

        release();
    });

    it('sends nothing, and breaks nothing, when no feature knows how to put it on a wire', async () => {
        expect(await sendOperation('alpha', { block: BLOCK, itemPath: null, name: null })).toBe(
            false,
        );
        expect(liveOperationsStore.getState().byConnection['alpha']).toBeUndefined();
    });
});
