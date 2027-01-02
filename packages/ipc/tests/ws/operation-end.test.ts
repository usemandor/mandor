import { describe, expect, it } from 'vitest';

import { localEndOf, operationEndOf, operationIdOf } from '../../src/ws/operation-end.js';
import type { ActivityRecord } from '../../src/ws/ws-activity.js';

function frame(
    message: 'next' | 'complete' | 'error' | 'lost' | 'interrupted' | 'start',
    direction: 'in' | 'out',
): ActivityRecord {
    return { at: 1, data: '{}', direction, graphql: { message, operationId: 'op-1' } };
}

describe('the operation a frame ends', () => {
    it('is the one the server completed or failed', () => {
        expect(operationEndOf(frame('complete', 'in'))).toBe('op-1');
        expect(operationEndOf(frame('error', 'in'))).toBe('op-1');
    });

    /** The app writes the frame of an operation the socket lost: it goes out and still ends it. */
    it('is the one the app wrote as lost', () => {
        expect(operationEndOf(frame('lost', 'out'))).toBe('op-1');
    });

    it('is the one the app wrote as interrupted, after the server had answered', () => {
        expect(operationEndOf(frame('interrupted', 'out'))).toBe('op-1');
    });

    it('is none for a frame that answers without ending, or that the app sent', () => {
        expect(operationEndOf(frame('next', 'in'))).toBeUndefined();
        expect(operationEndOf(frame('complete', 'out'))).toBeUndefined();
        expect(operationEndOf(frame('start', 'out'))).toBeUndefined();
    });

    it('is none for a frame of no operation', () => {
        const unnamed: ActivityRecord = {
            at: 1,
            data: '{}',
            direction: 'in',
            graphql: { message: 'complete' },
        };

        expect(operationEndOf(unnamed)).toBeUndefined();
        expect(operationEndOf({ at: 1, data: 'hola', direction: 'in' })).toBeUndefined();
    });
});

describe('how the app ended an operation', () => {
    it('says lost or interrupted for the frames it wrote, and nothing for those of the wire', () => {
        expect(localEndOf(frame('lost', 'out'))).toBe('lost');
        expect(localEndOf(frame('interrupted', 'out'))).toBe('interrupted');
        expect(localEndOf(frame('complete', 'in'))).toBeUndefined();
        expect(localEndOf({ at: 1, data: 'hola', direction: 'in' })).toBeUndefined();
    });
});

describe('the call a gRPC frame belongs to', () => {
    function of(name: 'message' | 'end' | 'lost', direction: 'in' | 'out' = 'in'): ActivityRecord {
        const grpc = { frame: name, callId: 'c1', method: 'shop.Orders/Talk' };

        return { at: 1, data: '', direction, grpc };
    }

    it('names the call of any of its frames', () => {
        expect(operationIdOf(of('message'))).toBe('c1');
        expect(operationIdOf({ at: 1, data: '', direction: 'in' })).toBeUndefined();
    });

    /** A lost call is written by the app, so its frame goes out and still ends it. */
    it('ends a call with its end or when it is given up as lost, not with a message', () => {
        expect(operationEndOf(of('end'))).toBe('c1');
        expect(operationEndOf(of('lost', 'out'))).toBe('c1');
        expect(operationEndOf(of('message'))).toBeUndefined();
    });
});
