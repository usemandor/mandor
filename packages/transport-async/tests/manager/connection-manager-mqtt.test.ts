import type { Packet } from 'mqtt-packet';
import { afterEach, describe, expect, it } from 'vitest';

import type { Behaviour } from '../support/mqtt-broker.js';
import {
    closeManaged,
    dropAndReturn,
    ID,
    managedBroker,
    NO_RECONNECT,
} from '../support/mqtt-manager.js';
import { waitFor } from '../support/wait-for.js';

/** Takes publishes and leaves them without an answer. */
const holding: Behaviour = (packet) => packet.cmd === 'publish';

/** A CONNACK that refuses with `code`, from the broker of either version. */
function refusing(code: number): Behaviour {
    return (packet, peer) => {
        if (packet.cmd !== 'connect') {
            return undefined;
        }

        const answer = peer.version() === 5 ? { reasonCode: code } : { returnCode: code };

        peer.send({ cmd: 'connack', sessionPresent: false, ...answer });

        return true;
    };
}

/** Refuses the lines after the first. */
function refusingTheNext(code: number): Behaviour {
    const refuse = refusing(code);
    let lines = 0;

    return (packet, peer) => {
        lines += packet.cmd === 'connect' ? 1 : 0;

        return lines > 1 ? refuse(packet, peer) : undefined;
    };
}

function publishing(
    sent: Partial<Extract<Packet, { cmd: 'publish' }>> & { topic: string },
): Packet {
    return { cmd: 'publish', payload: 'x', qos: 0, dup: false, retain: false, ...sent };
}

afterEach(closeManaged);

describe('what a managed MQTT connection puts on the timeline', () => {
    it('says the connection with what the broker settled', async () => {
        const managed = await managedBroker(undefined, { mqtt: { clientId: 'desk' } });

        await waitFor(() => {
            expect(managed.records).toMatchObject([
                {
                    broker: {
                        kind: 'connected',
                        clientId: 'desk',
                        sessionPresent: false,
                        keepaliveSeconds: 60,
                    },
                },
            ]);
        });
    });

    it('links the answer of the broker to the publish, with its QoS and flags', async () => {
        const managed = await managedBroker();

        await managed.manager.send({
            connectionId: ID,
            data: 'on',
            event: 'lamp',
            delivery: {
                qos: 1,
                retain: true,
                properties: { correlationData: new Uint8Array([1, 2]) },
            },
        });

        await waitFor(() => {
            const [out, reply] = managed.records.filter(({ broker }) => broker === undefined);

            expect(out).toMatchObject({
                direction: 'out',
                data: 'on',
                event: 'lamp',
                qos: 1,
                retain: true,
                properties: { correlationData: 'AQI=' },
            });
            expect(reply).toMatchObject({ direction: 'in', replyTo: out?.id, event: 'lamp' });
            expect(reply?.elapsedMs).toBeTypeOf('number');
        });
    });

    it('waits for no answer to a publish of QoS 0, whatever was asked', async () => {
        const managed = await managedBroker();

        await managed.manager.send({
            connectionId: ID,
            data: 'x',
            event: 'a',
            expectAck: { timeoutMs: 5 },
        });
        await managed.manager.send({ connectionId: ID, data: 'y', event: 'a' });

        await waitFor(() => {
            expect(managed.records.filter(({ direction }) => direction === 'out')).toHaveLength(2);
        });
        expect(managed.records.some(({ id }) => id !== undefined)).toBe(false);
    });

    it.each([
        ['the wait of the connection', { ackTimeoutMs: 50 }, undefined],
        ['the wait of the send', {}, { timeoutMs: 50 }],
    ])('says an answer that did not come within %s', async (_, how, expectAck) => {
        const managed = await managedBroker(holding, how);

        await managed.manager.send({
            connectionId: ID,
            data: 'x',
            event: 'a',
            delivery: { qos: 1 },
            expectAck,
        });

        await waitFor(() => {
            expect(managed.records.at(-1)).toMatchObject({ timedOut: true, event: 'a' });
        });
    });

    it('says nobody knows of the answer the line took', async () => {
        const managed = await managedBroker(holding);

        await managed.manager.send({
            connectionId: ID,
            data: 'x',
            event: 'a',
            delivery: { qos: 2 },
        });
        await waitFor(() => {
            expect(managed.server.peers[0]?.received.at(-1)?.cmd).toBe('publish');
        });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(managed.records.some(({ lost }) => lost === true)).toBe(true);
        });
        expect(managed.records.some(({ unsent }) => unsent === true)).toBe(false);
        // Nothing is sent again by itself.
        expect(managed.server.peers[1]?.received.map(({ cmd }) => cmd)).toEqual(['connect']);
    });

    it('keeps no record of a send the broker would not take', async () => {
        const managed = await managedBroker();

        await expect(
            managed.manager.send({ connectionId: ID, data: 'x', event: 'a/#' }),
        ).rejects.toMatchObject({ reason: 'topic' });
        await managed.manager.send({ connectionId: ID, data: 'y', event: 'a' });

        await waitFor(() => {
            expect(managed.records.filter(({ direction }) => direction === 'out')).toMatchObject([
                { data: 'y' },
            ]);
        });
    });

    it('records a message with its topic, its flags and its properties', async () => {
        const managed = await managedBroker();

        managed.server.peers[0]?.send(
            publishing({
                topic: 'a/b',
                qos: 1,
                messageId: 4,
                retain: true,
                dup: true,
                properties: { correlationData: Buffer.from([255]), contentType: 'text/plain' },
            }),
        );

        await waitFor(() => {
            expect(managed.records.at(-1)).toMatchObject({
                direction: 'in',
                data: 'x',
                event: 'a/b',
                qos: 1,
                retain: true,
                dup: true,
                properties: { correlationData: '/w==', contentType: 'text/plain' },
            });
        });
    });

    it('says what the broker said as it hung up', async () => {
        const managed = await managedBroker(undefined, { reconnect: NO_RECONNECT });

        managed.server.peers[0]?.send({ cmd: 'disconnect', reasonCode: 139 });

        await waitFor(() => {
            expect(managed.records.at(-1)?.broker).toEqual({
                kind: 'disconnected',
                reasonCode: 139,
                reason: 'Server shutting down',
            });
        });
    });
});

describe('whether a managed MQTT connection is dialed again', () => {
    it.each([
        ['5', 132],
        ['5', 133],
        ['5', 134],
        ['5', 135],
        ['5', 138],
        ['5', 140],
        ['5', 156],
        ['5', 157],
        ['3.1.1', 1],
        ['3.1.1', 2],
        ['3.1.1', 4],
        ['3.1.1', 5],
    ] as const)('stops at a later CONNACK of MQTT %s with the code %i', async (version, code) => {
        const managed = await managedBroker(refusingTheNext(code), { mqtt: { version } });

        managed.server.peers[0]?.cut();

        await waitFor(() => {
            expect(managed.states.at(-1)?.state).toBe('error');
        });
        expect(managed.server.peers).toHaveLength(2);
    });

    it.each([136, 137, 159])('tries again after the code %i', async (code) => {
        const managed = await managedBroker(refusingTheNext(code));

        managed.server.peers[0]?.cut();

        await waitFor(() => {
            expect(managed.server.peers.length).toBeGreaterThan(3);
        });
    });

    it('never dials again what was refused before it ever opened', async () => {
        const managed = await managedBroker(refusing(136));

        await waitFor(() => {
            expect(managed.states.at(-1)?.state).toBe('closed');
        });
        expect(managed.states.map(({ state }) => state)).not.toContain('reconnecting');
        expect(managed.server.peers).toHaveLength(1);
    });

    /** The token ran out: the return greets with a new one. Turned down again, it is no token. */
    it('comes back once when a broker hangs up with 135, and ends at the second', async () => {
        const managed = await managedBroker();

        managed.server.peers[0]?.send({ cmd: 'disconnect', reasonCode: 135 });
        await waitFor(() => {
            expect(managed.states.filter(({ state }) => state === 'open')).toHaveLength(2);
        });

        managed.server.peers[1]?.send({ cmd: 'disconnect', reasonCode: 135 });
        await waitFor(() => {
            expect(managed.states.at(-1)?.state).toBe('error');
        });
        expect(managed.server.peers).toHaveLength(2);
    });

    it.each([142, 149])('stops when a broker hangs up with %i', async (code) => {
        const managed = await managedBroker();

        managed.server.peers[0]?.send({ cmd: 'disconnect', reasonCode: code });

        await waitFor(() => {
            expect(managed.states.at(-1)?.state).toBe('error');
        });
        expect(managed.states.map(({ state }) => state)).not.toContain('reconnecting');
        expect(managed.server.peers).toHaveLength(1);
    });

    it('stops at a message past the cap, which the broker would send again', async () => {
        const managed = await managedBroker(undefined, { maximumMessageSizeBytes: 1_000 });

        managed.server.peers[0]?.write(Buffer.from([0x30, 0x80, 0x80, 0x80, 0x01]));

        await waitFor(() => {
            expect(managed.states.at(-1)?.state).toBe('error');
        });
        expect(managed.server.peers).toHaveLength(1);
    });
});
