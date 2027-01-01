import { describe, expect, it, vi } from 'vitest';

import type { WsMessage } from '../../src/client/ws-message.js';
import type { StompFrame } from '../../src/stomp/stomp-frame.js';
import { StompRefusedError } from '../../src/stomp/stomp-refused-error.js';
import { StompTraffic } from '../../src/stomp/stomp-traffic.js';
import { stompLineDouble } from '../support/stomp-line-double.js';

const NOTHING = new Uint8Array();

function trafficOnALine(onMessage: (message: WsMessage) => void = () => undefined) {
    const line = stompLineDouble();
    const traffic = new StompTraffic({ onMessage }, line.open, 60_000);
    const confirm = (index: number) => {
        traffic.outbound.receipts.confirm(line.headerAt(index, 'receipt') ?? '');
    };

    return { confirm, line, traffic };
}

describe('what travels over one open STOMP connection (StompTraffic)', () => {
    /** Whoever is shown a message may answer it at once, and from inside that very call. */
    it('lets a message be answered by whoever is being shown it', async () => {
        const answers: Promise<unknown>[] = [];
        const { confirm, line, traffic } = trafficOnALine(() => {
            answers.push(traffic.settling.acknowledge({ messageId: 'm1' }));
        });
        const subscribed = traffic.subscriber.subscribe({
            destination: '/queue/work',
            stomp: { ack: 'client-individual' },
        });
        const id = line.headerAt(0, 'id') ?? '';

        traffic.arrived({
            command: 'MESSAGE',
            headers: [
                ['subscription', id],
                ['message-id', 'm1'],
                ['ack', 'a1'],
            ],
            body: NOTHING,
        });

        expect(line.commands()).toEqual(['SUBSCRIBE', 'ACK']);
        expect(line.headerAt(1, 'id')).toBe('a1');
        // The message is proof enough of the subscription, receipt or none.
        await expect(subscribed).resolves.not.toHaveProperty('unconfirmed');
        confirm(1);
        await expect(answers[0]).resolves.toEqual({ confirmed: true });
    });

    it('tells what waits the words of an ERROR that named no receipt, once the line goes', async () => {
        const { traffic } = trafficOnALine();
        const asked = traffic.outbound.command('SEND', []);
        const error: StompFrame = { command: 'ERROR', headers: [], body: NOTHING };

        traffic.refused(error, new StompRefusedError('quota', 'quota exceeded'));
        traffic.lost();

        await expect(asked).rejects.toMatchObject({
            reason: 'connection-lost',
            message: expect.stringContaining('quota exceeded') as string,
        });
    });

    it('says goodbye with a receipt, and goes on only once it is answered', () => {
        const { line, traffic } = trafficOnALine();
        const answered = vi.fn();
        const goodbye = traffic.goodbye(answered);
        const receipt: StompFrame = {
            command: 'RECEIPT',
            headers: [['receipt-id', goodbye.headers[0]?.[1] ?? '']],
            body: NOTHING,
        };

        expect(goodbye.command).toBe('DISCONNECT');
        expect(line.commands()).toEqual([]);
        expect(answered).not.toHaveBeenCalled();

        traffic.outbound.receipts.answer(receipt);
        traffic.outbound.receipts.answer(receipt);
        traffic.lost();

        expect(answered).toHaveBeenCalledTimes(1);
    });
});
