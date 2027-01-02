import { describe, expect, it } from 'vitest';

import { wsStatePushSchema } from '../../src/index.js';

describe('ws:state push', () => {
    it('accepts a state of the socket life cycle', () => {
        const push = { connectionId: 'gateway', state: 'open' };

        expect(wsStatePushSchema.parse(push)).toEqual(push);
    });

    it('carries why the attempt before a retry could not open', () => {
        const push = { attempt: 2, connectionId: 'gateway', reason: 'tls', state: 'reconnecting' };

        expect(wsStatePushSchema.parse(push)).toEqual(push);
    });

    it('carries the id a stream went on from and the wait before the next attempt', () => {
        const opened = { connectionId: 'gateway', resumedAfter: '42', state: 'open' };
        const waiting = { connectionId: 'gateway', state: 'reconnecting', waitMs: 3000 };

        expect(wsStatePushSchema.parse(opened)).toEqual(opened);
        expect(wsStatePushSchema.parse(waiting)).toEqual(waiting);
    });

    it('carries that the server was who disconnected the socket', () => {
        const push = { byServer: true, connectionId: 'gateway', state: 'closed' };

        expect(wsStatePushSchema.parse(push)).toEqual(push);
    });

    it('carries how the socket before a retry ended: its close code and its words', () => {
        const push = {
            attempt: 1,
            closure: { code: 4403, reason: 'Forbidden' },
            connectionId: 'gateway',
            state: 'reconnecting',
        };

        expect(wsStatePushSchema.parse(push)).toEqual(push);
    });

    it('carries that the tries ran out, so the window can open the connection again', () => {
        const push = {
            attempt: 5,
            closure: { code: 1006, reason: '' },
            connectionId: 'gateway',
            exhausted: true,
            state: 'error',
        };

        expect(wsStatePushSchema.parse(push)).toEqual(push);
    });

    it('carries what the server answered to the attempt it follows', () => {
        const push = {
            answer: 'HTTP 503 Service Unavailable',
            attempt: 1,
            connectionId: 'gateway',
            reason: 'rejected',
            state: 'reconnecting',
        };

        expect(wsStatePushSchema.parse(push)).toEqual(push);
    });

    it('rejects an exhausted mark that is not a boolean', () => {
        const result = wsStatePushSchema.safeParse({
            connectionId: 'gateway',
            exhausted: 'yes',
            state: 'error',
        });

        expect(result.success).toBe(false);
    });

    it('rejects a closure whose code is not a whole number', () => {
        const result = wsStatePushSchema.safeParse({
            closure: { code: 'forbidden', reason: '' },
            connectionId: 'gateway',
            state: 'reconnecting',
        });

        expect(result.success).toBe(false);
    });

    it('rejects a state the socket can never be in', () => {
        const result = wsStatePushSchema.safeParse({ connectionId: 'gateway', state: 'sleeping' });

        expect(result.success).toBe(false);
    });
});
