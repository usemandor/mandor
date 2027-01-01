import { describe, expect, it } from 'vitest';

import type { StompHeader } from '../../src/stomp/stomp-frame.js';
import { messageOf } from '../../src/stomp/stomp-inbound.js';

function message(headers: readonly StompHeader[], body = new Uint8Array()) {
    return messageOf({ command: 'MESSAGE', headers, body });
}

describe('a MESSAGE as the timeline takes it (messageOf)', () => {
    /** STOMP 1.2: of a header written twice, the first one counts. */
    it('reads the first of a header written twice, and shows both as they came', () => {
        const headers: StompHeader[] = [
            ['destination', '/queue/first'],
            ['destination', '/queue/second'],
            ['message-id', '1'],
            ['message-id', '2'],
        ];

        expect(message(headers)).toMatchObject({
            event: '/queue/first',
            eventId: '1',
            properties: { userProperties: headers },
        });
    });

    /** Only an id this side wrote is a number: another's is not turned into one. */
    it('names no subscription when its id is not one of this side', () => {
        const read = message([['subscription', 'sub-0']]);

        expect(read.properties).not.toHaveProperty('subscriptionIds');
    });

    it('says a message is a redelivery only as the server says it', () => {
        expect(message([])).not.toHaveProperty('dup');
        expect(message([['redelivered', 'false']])).toMatchObject({ dup: false });
        expect(message([['redelivered', 'true']])).toMatchObject({ dup: true });
    });

    it('reads no body as an empty text, and keeps every byte of one that opens with a mark', () => {
        expect(message([])).toMatchObject({ kind: 'text', data: '' });
        expect(message([], new Uint8Array([0xef, 0xbb, 0xbf, 0x7b]))).toMatchObject({
            kind: 'text',
            data: '\uFEFF{',
        });
    });
});
