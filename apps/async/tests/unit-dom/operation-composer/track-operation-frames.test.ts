import type { ActivityRecord } from '@mandor/ipc';
import { beforeEach, describe, expect, it } from 'vitest';

import { liveOperationsStore } from '../../../src/renderer/operation-composer/live-operations-store.js';
import { trackOperationFrames } from '../../../src/renderer/operation-composer/track-operation-frames.js';

function frame(
    message: 'next' | 'complete' | 'error' | 'start' | 'ping' | 'lost' | 'interrupted',
    operationId: string | undefined,
    direction: 'in' | 'out' = 'in',
): ActivityRecord {
    return {
        at: 1,
        data: '{}',
        direction,
        graphql: operationId === undefined ? { message } : { message, operationId },
    };
}

beforeEach(() => {
    liveOperationsStore.getState().reset();
    liveOperationsStore
        .getState()
        .begin('alpha', { name: 'Tick', operationId: 'op-1', startedAt: 1 });
    liveOperationsStore
        .getState()
        .begin('alpha', { name: null, operationId: 'op-2', startedAt: 2 });
});

describe('tracking the frames of the operations of a connection', () => {
    it('names an incoming frame after the operation it answers', () => {
        expect(trackOperationFrames('alpha', [frame('next', 'op-1')])[0]?.origin).toBe('Tick');
    });

    it('leaves the operation alive while it answers, and takes it off when it completes or fails', () => {
        trackOperationFrames('alpha', [frame('next', 'op-1')]);

        expect(liveOperationsStore.getState().byConnection['alpha']).toHaveLength(2);

        trackOperationFrames('alpha', [frame('complete', 'op-1'), frame('error', 'op-2')]);

        expect(liveOperationsStore.getState().byConnection['alpha']).toEqual([]);
    });

    /** The frame of a lost operation is written by the app, so it goes out: it ends the operation all the same. */
    it('takes off the list an operation the socket lost, and names the frame after it', () => {
        const tracked = trackOperationFrames('alpha', [frame('lost', 'op-1', 'out')]);

        expect(tracked[0]?.origin).toBe('Tick');
        expect(
            liveOperationsStore.getState().byConnection['alpha']?.map((each) => each.operationId),
        ).toEqual(['op-2']);
    });

    it('takes off the list an operation the socket interrupted after it answered', () => {
        const tracked = trackOperationFrames('alpha', [frame('interrupted', 'op-1', 'out')]);

        expect(tracked[0]?.origin).toBe('Tick');
        expect(
            liveOperationsStore.getState().byConnection['alpha']?.map((each) => each.operationId),
        ).toEqual(['op-2']);
    });

    it('still names the frame that ends the operation', () => {
        expect(trackOperationFrames('alpha', [frame('complete', 'op-1')])[0]?.origin).toBe('Tick');
    });

    it('passes by what it cannot name: the socket frames, the outgoing ones, the unknown ids', () => {
        const records = [
            frame('ping', undefined),
            frame('start', 'op-1', 'out'),
            frame('next', 'op-2'),
            frame('next', 'op-9'),
        ];

        expect(trackOperationFrames('alpha', records)).toEqual(records);
    });

    it('keeps the name a frame already carries', () => {
        const named = { ...frame('next', 'op-1'), origin: 'Other' };

        expect(trackOperationFrames('alpha', [named])[0]?.origin).toBe('Other');
    });

    /** The server may answer an operation in the same breath as the stop: the frame crossed it. */
    it('names a frame that arrives after its operation ended, and marks it late', () => {
        liveOperationsStore.getState().end('alpha', 'op-1');

        const [tracked] = trackOperationFrames('alpha', [frame('next', 'op-1')]);

        expect(tracked).toMatchObject({ late: true, origin: 'Tick' });
    });

    it('marks late the frame of an operation nobody named too, with no name to give it', () => {
        liveOperationsStore.getState().end('alpha', 'op-2');

        const [tracked] = trackOperationFrames('alpha', [frame('next', 'op-2')]);

        expect(tracked).toMatchObject({ late: true });
        expect(tracked?.origin).toBeUndefined();
    });

    it('does not mark late the frame that ends the operation, nor the ones before it', () => {
        const [answer, ending, after] = trackOperationFrames('alpha', [
            frame('next', 'op-1'),
            frame('complete', 'op-1'),
            frame('next', 'op-1'),
        ]);

        expect(answer?.late).toBeUndefined();
        expect(ending?.late).toBeUndefined();
        expect(after).toMatchObject({ late: true, origin: 'Tick' });
    });

    it('passes as it came a frame of an operation no list holds', () => {
        const unknown = frame('next', 'op-9');

        expect(trackOperationFrames('alpha', [unknown])[0]).toEqual(unknown);
        expect(trackOperationFrames('beta', [frame('next', 'op-1')])[0]?.late).toBeUndefined();
    });

    it('stops naming the late frames of a connection that forgot its operations', () => {
        liveOperationsStore.getState().end('alpha', 'op-1');
        liveOperationsStore.getState().clear('alpha');

        const [tracked] = trackOperationFrames('alpha', [frame('next', 'op-1')]);

        expect(tracked?.late).toBeUndefined();
        expect(tracked?.origin).toBeUndefined();
    });
});

/** Main crosses only the tail of a flood: the end of an operation can stay behind in its front. */
describe('an operation that ended among the frames main left behind', () => {
    it('leaves the list, and a frame of it that crossed reads late', () => {
        const tracked = trackOperationFrames('alpha', [frame('next', 'op-1')], ['op-1']);

        expect(
            liveOperationsStore.getState().byConnection['alpha']?.map((each) => each.operationId),
        ).toEqual(['op-2']);
        expect(tracked[0]).toMatchObject({ late: true, origin: 'Tick' });
    });
});

describe('tracking the frames of the calls of a connection', () => {
    function call(
        name: 'waiting' | 'start' | 'message' | 'half-close' | 'end',
        direction: 'in' | 'out' = 'in',
    ): ActivityRecord {
        const grpc = { frame: name, callId: 'c1', method: 'shop.Orders/Talk' };

        return { at: 1, data: '', direction, grpc };
    }

    function held() {
        return liveOperationsStore.getState().byConnection['beta']?.[0]?.call;
    }

    beforeEach(() => {
        liveOperationsStore.getState().begin('beta', {
            name: 'Orders/Talk',
            operationId: 'c1',
            startedAt: 1,
            call: { method: 'shop.Orders/Talk', sending: true, waiting: false },
        });
    });

    it('says a call waits until it goes out', () => {
        trackOperationFrames('beta', [call('waiting', 'out')]);

        expect(held()).toMatchObject({ waiting: true });

        trackOperationFrames('beta', [call('start', 'out')]);

        expect(held()).toMatchObject({ waiting: false, sending: true });
    });

    it('stops sending on a call whose sending ended, and takes it off when it ends', () => {
        const tracked = trackOperationFrames('beta', [call('half-close', 'out')]);

        expect(tracked[0]?.origin).toBe('Orders/Talk');
        expect(held()).toMatchObject({ sending: false });

        trackOperationFrames('beta', [call('end')]);

        expect(liveOperationsStore.getState().byConnection['beta']).toEqual([]);
    });
});
