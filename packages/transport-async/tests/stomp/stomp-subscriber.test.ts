import { describe, expect, it } from 'vitest';

import { UnsendableValueError } from '../../src/client/unsendable-value-error.js';
import { StompOutbound } from '../../src/stomp/stomp-outbound.js';
import { StompRefusedError } from '../../src/stomp/stomp-refused-error.js';
import { StompSubscriber } from '../../src/stomp/stomp-subscriber.js';
import { StompUnacked } from '../../src/stomp/stomp-unacked.js';
import { stompLineDouble } from '../support/stomp-line-double.js';

const NEWS = { destination: '/topic/news' };

function subscriberOnALine() {
    const line = stompLineDouble();
    const outbound = new StompOutbound(line.open, 60_000);
    const subscriber = new StompSubscriber(outbound, new StompUnacked());
    const receiptOf = (index: number) => line.headerAt(index, 'receipt') ?? '';

    return { line, outbound, receiptOf, subscriber };
}

describe('the subscriptions of one line (StompSubscriber)', () => {
    /** The first SUBSCRIBE is still in flight when the second ends it. */
    it('leaves the newer subscription standing when the one it replaced is refused late', async () => {
        const { line, outbound, receiptOf, subscriber } = subscriberOnALine();
        const first = subscriber.subscribe(NEWS);
        const second = subscriber.subscribe(NEWS);

        outbound.receipts.refuse(receiptOf(0), new StompRefusedError('no', 'no'));
        await expect(first).rejects.toMatchObject({ reason: 'refused' });
        outbound.receipts.confirm(receiptOf(2));
        await expect(second).resolves.not.toHaveProperty('unconfirmed');

        const ended = subscriber.unsubscribe(NEWS.destination);

        expect(line.commands()).toEqual(['SUBSCRIBE', 'UNSUBSCRIBE', 'SUBSCRIBE', 'UNSUBSCRIBE']);
        expect(line.headerAt(3, 'id')).toBe(line.headerAt(2, 'id'));
        outbound.receipts.confirm(receiptOf(3));
        await expect(ended).resolves.toBeUndefined();
    });

    /** The broker must not lose what stood to a frame that never leaves. */
    it('keeps the subscription that stood when the new one cannot be written', async () => {
        const { line, outbound, receiptOf, subscriber } = subscriberOnALine();
        const held = subscriber.subscribe(NEWS);

        outbound.receipts.confirm(receiptOf(0));
        await held;

        const refused = subscriber.subscribe({
            ...NEWS,
            stomp: { headers: [['selector', 'a\0b']] },
        });

        expect(line.commands()).toEqual(['SUBSCRIBE']);
        await expect(refused).rejects.toBeInstanceOf(UnsendableValueError);

        const ended = subscriber.unsubscribe(NEWS.destination);

        expect(line.headerAt(1, 'id')).toBe(line.headerAt(0, 'id'));
        outbound.receipts.confirm(receiptOf(1));
        await expect(ended).resolves.toBeUndefined();
    });

    /** An answer to a message of an earlier line names a subscription this one must not have. */
    it('never gives an id twice, not even to another line', () => {
        const earlier = subscriberOnALine();
        const later = subscriberOnALine();

        void earlier.subscriber.subscribe(NEWS);
        void later.subscriber.subscribe(NEWS);

        expect(later.line.headerAt(0, 'id')).not.toBe(earlier.line.headerAt(0, 'id'));
        earlier.outbound.receipts.confirm(earlier.receiptOf(0));
        later.outbound.receipts.confirm(later.receiptOf(0));
    });

    it('rejects as a subscription once the line is gone, also for a destination it holds', async () => {
        const { line, outbound, receiptOf, subscriber } = subscriberOnALine();
        const held = subscriber.subscribe(NEWS);

        outbound.receipts.confirm(receiptOf(0));
        await held;
        line.cut();

        for (const destination of [NEWS.destination, '/topic/other']) {
            await expect(subscriber.subscribe({ destination })).rejects.toMatchObject({
                name: 'SubscriptionError',
                reason: 'connection-lost',
            });
        }
    });
});
