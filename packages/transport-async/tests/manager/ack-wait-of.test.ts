import { describe, expect, it } from 'vitest';

import { ackWaitOf } from '../../src/manager/ack-wait-of.js';

const SEND = { connectionId: 'c', data: 'x' };
const ASKED = { ...SEND, expectAck: { timeoutMs: 5 } };

describe('the wait an emission opens', () => {
    it('opens one for each message of QoS 1 or 2 over MQTT, asked or not', () => {
        const opened = { transport: 'mqtt' } as const;

        expect(ackWaitOf({ ...SEND, delivery: { qos: 1 } }, opened)).toEqual({
            timeoutMs: 30_000,
        });
        expect(
            ackWaitOf({ ...SEND, delivery: { qos: 2 } }, { ...opened, ackTimeoutMs: 9 }),
        ).toEqual({ timeoutMs: 9 });
        expect(ackWaitOf({ ...ASKED, delivery: { qos: 2 } }, opened)).toEqual({ timeoutMs: 5 });
        expect(ackWaitOf(ASKED, opened)).toBeUndefined();
    });

    it('opens one over STOMP only for a send that asks for a receipt', () => {
        const opened = { transport: 'stomp' } as const;
        const receipt = { ...SEND, delivery: { stomp: { receipt: true } } };

        expect(ackWaitOf(receipt, opened)).toEqual({ timeoutMs: 30_000 });
        expect(ackWaitOf(receipt, { ...opened, ackTimeoutMs: 9 })).toEqual({ timeoutMs: 9 });
        expect(ackWaitOf(ASKED, opened)).toBeUndefined();
    });

    it.each(['websocket', 'socketio', 'graphql', 'sse'] as const)(
        'opens only what the sender asks for over %s',
        (transport) => {
            expect(ackWaitOf(SEND, { transport })).toBeUndefined();
            expect(ackWaitOf(ASKED, { transport })).toEqual({ timeoutMs: 5 });
        },
    );
});
