import type { Packet } from 'mqtt-packet';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Behaviour } from '../support/mqtt-broker.js';
import {
    closeManaged,
    dropAndReturn,
    ID,
    keeping,
    managedBroker,
    type MqttManagerWatch,
} from '../support/mqtt-manager.js';
import { waitFor } from '../support/wait-for.js';

afterEach(closeManaged);

const KEPT = { mqtt: { clientId: 'desk', cleanSession: false } };
const MESSAGE = {
    cmd: 'publish',
    messageId: 7,
    topic: 'a',
    payload: 'once',
    qos: 2,
    dup: false,
    retain: false,
} as const;

function packets(managed: MqttManagerWatch, line: number, cmd: Packet['cmd']): Packet[] {
    return managed.server.peers[line]?.received.filter((packet) => packet.cmd === cmd) ?? [];
}

/** The messages the timeline shows as arrived. */
function shown({ records }: MqttManagerWatch): unknown[] {
    return records.filter(({ data }) => data === 'once').map(({ event }) => event);
}

/** Sends `MESSAGE` on the first line and lets the line go before releasing it. */
async function receivedAndCut(kept: boolean): Promise<MqttManagerWatch> {
    const managed = await managedBroker(keeping(kept), kept ? KEPT : {});

    managed.server.peers[0]?.send(MESSAGE);
    await waitFor(() => {
        expect(packets(managed, 0, 'pubrec')).toHaveLength(1);
    });
    await dropAndReturn(managed);

    return managed;
}

/** Sends a PUBREL and waits for the client to have answered it. */
async function release(managed: MqttManagerWatch): Promise<void> {
    managed.server.peers[1]?.send({ cmd: 'pubrel', messageId: 7 });
    await waitFor(() => {
        expect(packets(managed, 1, 'pubcomp')).toHaveLength(1);
    });
}

describe('a QoS 2 message whose PUBREL comes on the next line', () => {
    it('is shown once when the broker kept the session', async () => {
        const managed = await receivedAndCut(true);

        await release(managed);

        await waitFor(() => {
            expect(shown(managed)).toEqual(['a']);
        });
    });

    it('is shown once when the broker sends it again first', async () => {
        const managed = await receivedAndCut(true);

        managed.server.peers[1]?.send({ ...MESSAGE, dup: true });
        await release(managed);

        await waitFor(() => {
            expect(shown(managed)).toEqual(['a']);
        });
    });

    it('is not shown when the broker kept no session', async () => {
        const managed = await receivedAndCut(false);

        await release(managed);
        managed.server.peers[1]?.send({ ...MESSAGE, qos: 0, topic: 'marker' });

        await waitFor(() => {
            expect(shown(managed)).toEqual(['marker']);
        });
    });
});

describe('the packet id of a publish on a new line', () => {
    it('is not one the kept session still holds from a QoS 2 publish', async () => {
        // The library draws where each line starts counting: the same draw on both.
        const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        let publishes = 0;
        const unanswered: Behaviour = (packet) => {
            publishes += packet.cmd === 'publish' ? 1 : 0;

            return packet.cmd === 'publish' && publishes === 1;
        };

        const managed = await managedBroker(keeping(true, unanswered), KEPT);
        const publication = {
            connectionId: ID,
            data: 'x',
            event: 'a',
            delivery: { qos: 2 },
        } as const;

        await managed.manager.send(publication);
        await waitFor(() => {
            expect(packets(managed, 0, 'publish')).toHaveLength(1);
        });
        await dropAndReturn(managed);
        await managed.manager.send(publication);
        await waitFor(() => {
            expect(packets(managed, 1, 'publish')).toHaveLength(1);
        });
        random.mockRestore();

        expect(packets(managed, 1, 'publish')[0]?.messageId).not.toBe(
            packets(managed, 0, 'publish')[0]?.messageId,
        );
    });
});
