import { generate, type Packet } from 'mqtt-packet';
import { afterEach, describe, expect, it } from 'vitest';

import type { ActivityRecord } from '../../src/index.js';
import type { Behaviour } from '../support/mqtt-broker.js';
import { closeManaged, dropAndReturn, ID, managedBroker } from '../support/mqtt-manager.js';
import { headerIn } from '../support/stomp-bench.js';
import { closeStomp, managedStomp } from '../support/stomp-manager.js';
import { connectedFrame, type StompScript } from '../support/stomp-server.js';
import { waitFor } from '../support/wait-for.js';

afterEach(async () => {
    await closeManaged();
    await closeStomp();
});

/** What a broker keeps for whoever subscribes, sent in the very bytes that grant it. */
const grantingWithMessages: Behaviour = (packet, peer) => {
    if (packet.cmd !== 'subscribe') {
        return undefined;
    }

    const kept: Packet = {
        cmd: 'publish',
        topic: 'a',
        payload: 'kept',
        qos: 0,
        retain: true,
        dup: false,
        properties: {},
    };
    const answer: Packet = { cmd: 'suback', messageId: packet.messageId ?? 0, granted: [0] };
    const written = [answer, kept, kept].map((each) => generate(each, { protocolVersion: 5 }));

    peer.write(Buffer.concat(written));

    return true;
};

/** The same of a STOMP server: its receipt and two messages in one write. */
const confirmingWithMessages: StompScript = (frame, peer) => {
    if (frame.startsWith('CONNECT\n') || frame.startsWith('STOMP\n')) {
        peer.write(connectedFrame());
    }

    if (!frame.startsWith('SUBSCRIBE\n')) {
        return;
    }

    const id = headerIn(frame, 'id') ?? '';
    const message = `MESSAGE\nsubscription:${id}\nmessage-id:m\ndestination:a\n\nkept\0`;

    peer.write(`RECEIPT\nreceipt-id:${headerIn(frame, 'receipt') ?? ''}\n\n\0${message}${message}`);
};

/** The timeline as it reads: what the broker said of the subscription, and the messages. */
function read(records: readonly ActivityRecord[]): string[] {
    return records
        .filter(({ broker }) => broker === undefined)
        .map(({ subscription, data }) => subscription ?? data);
}

describe('a subscription granted in the same bytes as its first messages', () => {
    it('is said ahead of them over MQTT, and again on a new line', async () => {
        const managed = await managedBroker(grantingWithMessages);
        const once = ['subscribed', 'kept', 'kept'];

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        await waitFor(() => {
            expect(read(managed.records)).toEqual(once);
        });

        await dropAndReturn(managed);
        await waitFor(() => {
            expect(read(managed.records)).toEqual([...once, ...once]);
        });
    });

    it('is said ahead of them over STOMP', async () => {
        const { manager, records } = await managedStomp(confirmingWithMessages);

        await manager.subscribe({ connectionId: ID, destination: 'a' });

        await waitFor(() => {
            expect(read(records)).toEqual(['subscribed', 'kept', 'kept']);
        });
    });
});
