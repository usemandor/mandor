import { describe, expect, it } from 'vitest';

import type { StompFrame, StompHeader } from '../../src/stomp/stomp-frame.js';
import { StompUnacked, UNACKED_PER_SUBSCRIPTION } from '../../src/stomp/stomp-unacked.js';

function message(id: string | undefined, subscription?: string): StompFrame {
    const headers: StompHeader[] = [
        ...(id === undefined ? [] : [['message-id', id] as const]),
        ...(subscription === undefined ? [] : [['subscription', subscription] as const]),
    ];

    return { command: 'MESSAGE', headers, body: new Uint8Array() };
}

describe('the messages that wait for an answer', () => {
    it('lets the oldest go past the most it keeps for a subscription', () => {
        const unacked = new StompUnacked();

        unacked.subscribed('1', 'client-individual');

        for (let at = 0; at <= UNACKED_PER_SUBSCRIPTION; at += 1) {
            unacked.keep(message(String(at), '1'));
        }

        expect(() => unacked.take('0', 1, undefined)).toThrow('no message');
        expect(unacked.take('1', 1, undefined).messageId).toBe('1');
    });

    it('keeps one with no subscription named, and answers it by its id', () => {
        const unacked = new StompUnacked();

        unacked.keep(message('m'));

        expect(unacked.take('m', undefined, undefined)).toMatchObject({ messageId: 'm' });
        expect(() => unacked.take('m', undefined, undefined)).toThrow('no message');
    });

    it('keeps none without an id, nor of a subscription it does not have', () => {
        const unacked = new StompUnacked();

        unacked.keep(message(undefined));
        unacked.keep(message('m', '/temp-queue/replies'));

        expect(() => unacked.take('m', undefined, undefined)).toThrow('no message');
    });

    it('moves one delivered again behind what arrived since', () => {
        const unacked = new StompUnacked();

        unacked.subscribed('1', 'client');
        unacked.keep(message('a', '1'));
        unacked.keep(message('b', '1'));
        unacked.keep(message('a', '1'));
        unacked.take('b', 1, undefined);

        expect(unacked.take('a', 1, undefined).messageId).toBe('a');
    });

    it('says how the answer of each one it keeps counts, and nothing of the rest', () => {
        const unacked = new StompUnacked();

        unacked.subscribed('1', 'client');
        unacked.subscribed('2', 'auto');

        expect(unacked.keep(message('a', '1'))).toBe('client');
        expect(unacked.keep(message('m'))).toBe('client-individual');
        expect(unacked.keep(message('b', '2'))).toBeUndefined();
        expect(unacked.keep(message(undefined, '1'))).toBeUndefined();
    });
});
