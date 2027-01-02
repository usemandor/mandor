import { describe, expect, it } from 'vitest';

import { StompOutbound } from '../../src/stomp/stomp-outbound.js';
import { StompSettling } from '../../src/stomp/stomp-settling.js';
import { StompUnacked } from '../../src/stomp/stomp-unacked.js';
import type { StompVersion } from '../../src/stomp/stomp-version.js';
import { stompLineDouble } from '../support/stomp-line-double.js';

/** One message of subscription 1 waiting for its answer, over a line that agreed a version. */
function oneWaiting(agreed: StompVersion, headers: [string, string][] = []) {
    const line = stompLineDouble(agreed);
    const outbound = new StompOutbound(line.open, 60_000);
    const unacked = new StompUnacked();

    unacked.subscribed('1', 'client-individual');
    unacked.keep({
        command: 'MESSAGE',
        headers: [['subscription', '1'], ['message-id', 'm'], ...headers],
        body: new Uint8Array(),
    });

    return { line, outbound, settling: new StompSettling(outbound, unacked) };
}

describe('the answers to the messages of a connection (StompSettling)', () => {
    it.each([
        ['1.0', { 'message-id': 'm', subscription: undefined, id: undefined }],
        ['1.1', { 'message-id': 'm', subscription: '1', id: undefined }],
        ['1.2', { 'message-id': undefined, subscription: undefined, id: 'a' }],
    ] as const)('names the message as STOMP %s does', async (version, named) => {
        const { line, outbound, settling } = oneWaiting(version, [['ack', 'a']]);
        const answered = settling.acknowledge({ messageId: 'm' });

        outbound.receipts.confirm(line.headerAt(0, 'receipt') ?? '');

        await expect(answered).resolves.toEqual({ confirmed: true });
        expect(line.commands()).toEqual(['ACK']);
        expect({
            'message-id': line.headerAt(0, 'message-id'),
            subscription: line.headerAt(0, 'subscription'),
            id: line.headerAt(0, 'id'),
        }).toEqual(named);
    });

    it('names a 1.2 message by its own id when the server gave none to answer with', async () => {
        const { line, outbound, settling } = oneWaiting('1.2');
        const answered = settling.acknowledge({ messageId: 'm', refuse: true });

        outbound.receipts.confirm(line.headerAt(0, 'receipt') ?? '');

        await expect(answered).resolves.toEqual({ confirmed: true });
        expect(line.commands()).toEqual(['NACK']);
        expect(line.headerAt(0, 'id')).toBe('m');
    });

    it('refuses nothing in STOMP 1.0, and the message can still be accepted', async () => {
        const { line, outbound, settling } = oneWaiting('1.0');

        await expect(settling.acknowledge({ messageId: 'm', refuse: true })).rejects.toMatchObject({
            reason: 'unsupported',
        });

        const answered = settling.acknowledge({ messageId: 'm' });

        outbound.receipts.confirm(line.headerAt(0, 'receipt') ?? '');

        await expect(answered).resolves.toEqual({ confirmed: true });
        expect(line.commands()).toEqual(['ACK']);
    });
});
