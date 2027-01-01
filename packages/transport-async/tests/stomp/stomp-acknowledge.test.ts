import { describe, expect, it } from 'vitest';

import type { StompAckMode } from '../../src/stomp/stomp-options.js';
import {
    accepting,
    confirming,
    headerIn,
    messageFrame,
    refusing,
    refusingByBody,
    stompBench,
} from '../support/stomp-bench.js';
import type { StompScript, StompTestServer } from '../support/stomp-server.js';
import type { StompClientOptions } from '../../src/stomp/stomp-client-options.js';
import { waitFor } from '../support/wait-for.js';

const { broker, opened } = stompBench();

/** A connection subscribed to one queue, and the id it subscribed with. */
async function subscribed(
    script: StompScript = confirming(),
    ack: StompAckMode = 'client-individual',
    options: StompClientOptions = {},
) {
    const server = await broker(script);
    const watched = await opened(server.url, options);

    await watched.client.subscriptions.subscribe({ destination: '/queue/a', stomp: { ack } });

    const asked = server.frames.find((frame) => frame.startsWith('SUBSCRIBE\n'));
    const id = headerIn(asked, 'id') ?? '';

    async function delivered(...ids: string[]): Promise<void> {
        const before = watched.messages.length;

        for (const messageId of ids) {
            server.peers[0]?.write(
                messageFrame([
                    `subscription:${id}`,
                    `message-id:${messageId}`,
                    `ack:ack-of-${messageId}`,
                    'destination:/queue/a',
                ]),
            );
        }

        await waitFor(() => {
            expect(watched.messages).toHaveLength(before + ids.length);
        });
    }

    return { ...watched, server, id, subscription: Number(id), delivered };
}

function answersIn(server: StompTestServer): string[] {
    return server.frames.filter((frame) => /^N?ACK\n/u.test(frame));
}

describe('answering a message', () => {
    it.each([
        ['1.0', false],
        ['1.2', true],
    ])('says on STOMP %s what a received message waits to be told', async (version, refusable) => {
        const { messages, delivered } = await subscribed(confirming(version), 'client');

        await delivered('m');

        expect(messages.at(-1)).toMatchObject({ ackDue: { mode: 'client', refusable } });
    });

    it.each([
        ['1.0', () => ({ 'message-id': 'm' })],
        ['1.1', (id: string) => ({ 'message-id': 'm', subscription: id })],
        ['1.2', () => ({ id: 'ack-of-m' })],
    ])('names it as STOMP %s does', async (version, headers) => {
        const { client, server, id, subscription, delivered } = await subscribed(
            confirming(version),
        );

        await delivered('m');

        await expect(client.stomp.acknowledge({ messageId: 'm', subscription })).resolves.toEqual({
            confirmed: true,
        });

        const [answer] = answersIn(server);

        expect(answer?.startsWith('ACK\n')).toBe(true);

        for (const [name, value] of Object.entries(headers(id))) {
            expect(headerIn(answer, name)).toBe(value);
        }
    });

    it.each(['1.1', '1.2'])('turns it down with NACK in STOMP %s', async (version) => {
        const { client, server, delivered } = await subscribed(confirming(version));

        await delivered('m');
        await client.stomp.acknowledge({ messageId: 'm', refuse: true });

        expect(answersIn(server)[0]?.startsWith('NACK\n')).toBe(true);
    });

    it('has no NACK in STOMP 1.0, and keeps the message waiting', async () => {
        const { client, server, delivered } = await subscribed(confirming('1.0'));

        await delivered('m');

        await expect(
            client.stomp.acknowledge({ messageId: 'm', refuse: true }),
        ).rejects.toMatchObject({ reason: 'unsupported' });
        await client.stomp.acknowledge({ messageId: 'm' });
        expect(answersIn(server)).toHaveLength(1);
    });

    it('says a server that sends no receipt confirmed nothing', async () => {
        const server = await broker(accepting());
        const { client, messages } = await opened(server.url, { answerTimeoutMs: 20 });

        server.peers[0]?.write(messageFrame(['message-id:m', 'ack:x', 'destination:/q']));
        await waitFor(() => {
            expect(messages).toHaveLength(1);
        });

        await expect(client.stomp.acknowledge({ messageId: 'm' })).resolves.toEqual({
            confirmed: false,
        });
    });

    it('is refused by the ERROR that names it', async () => {
        const { client, subscription, delivered } = await subscribed(
            refusing('ACK', 'unknown ack'),
            'client',
            { answerTimeoutMs: 20 },
        );

        await delivered('m');

        await expect(
            client.stomp.acknowledge({ messageId: 'm', subscription }),
        ).rejects.toMatchObject({ reason: 'refused', message: 'unknown ack' });
    });

    it('is refused with the body of an ERROR that has no message header', async () => {
        const { client, subscription, delivered } = await subscribed(
            refusingByBody('ACK', 'unknown ack'),
            'client',
            { answerTimeoutMs: 20 },
        );

        await delivered('m');

        await expect(
            client.stomp.acknowledge({ messageId: 'm', subscription }),
        ).rejects.toMatchObject({ reason: 'refused', message: 'unknown ack' });
    });

    it('is not answered twice, nor when nothing asked for an answer', async () => {
        const auto = await subscribed(confirming(), 'auto');
        const individual = await subscribed();

        await auto.delivered('m');
        await individual.delivered('m');
        await individual.client.stomp.acknowledge({ messageId: 'm' });

        for (const client of [auto.client, individual.client]) {
            await expect(client.stomp.acknowledge({ messageId: 'm' })).rejects.toMatchObject({
                reason: 'invalid',
            });
        }

        expect(answersIn(auto.server)).toEqual([]);
        expect(answersIn(individual.server)).toHaveLength(1);
    });

    it('covers what came before in `client` mode, and only itself in `client-individual`', async () => {
        const all = await subscribed(confirming(), 'client');
        const one = await subscribed();

        for (const each of [all, one]) {
            await each.delivered('m1', 'm2', 'm3');
            await each.client.stomp.acknowledge({ messageId: 'm2' });
        }

        await expect(all.client.stomp.acknowledge({ messageId: 'm1' })).rejects.toMatchObject({
            reason: 'invalid',
        });
        await all.client.stomp.acknowledge({ messageId: 'm3' });
        await one.client.stomp.acknowledge({ messageId: 'm1' });
    });

    it('is refused for a subscription that ended', async () => {
        const { client, server, subscription, delivered } = await subscribed();

        await delivered('m');
        await client.subscriptions.unsubscribe('/queue/a');

        await expect(client.stomp.acknowledge({ messageId: 'm', subscription })).rejects.toThrow(
            'gone',
        );
        expect(answersIn(server)).toEqual([]);
    });

    it('is refused for a message of an earlier connection, even one with the same id', async () => {
        const earlier = await subscribed();

        await earlier.delivered('m');
        earlier.client.dispose();

        const later = await subscribed();

        await later.delivered('m');

        await expect(
            later.client.stomp.acknowledge({
                messageId: 'm',
                subscription: earlier.subscription,
            }),
        ).rejects.toMatchObject({ reason: 'invalid' });
        await expect(earlier.client.stomp.acknowledge({ messageId: 'm' })).rejects.toMatchObject({
            reason: 'connection-lost',
        });
        expect(answersIn(later.server)).toEqual([]);
    });

    it('is not done by closing', async () => {
        const { client, server, delivered, closed } = await subscribed();

        await delivered('m');
        client.close();
        await closed();

        expect(answersIn(server)).toEqual([]);
    });
});

describe('a transaction', () => {
    it('holds what it answers until it commits', async () => {
        const { client, server, delivered } = await subscribed(confirming(), 'client');

        await delivered('m1', 'm2');
        await expect(
            client.stomp.transaction({ action: 'begin', transaction: 't' }),
        ).resolves.toEqual({ confirmed: true });
        client.send('x', { event: '/queue/b', delivery: { stomp: { transaction: 't' } } });
        await client.stomp.acknowledge({ messageId: 'm1', transaction: 't' });

        await expect(client.stomp.acknowledge({ messageId: 'm1' })).rejects.toMatchObject({
            reason: 'invalid',
        });
        await client.stomp.acknowledge({ messageId: 'm2', transaction: 't' });
        await client.stomp.transaction({ action: 'commit', transaction: 't' });

        await expect(client.stomp.acknowledge({ messageId: 'm1' })).rejects.toMatchObject({
            reason: 'invalid',
        });

        for (const command of ['BEGIN', 'SEND', 'ACK', 'COMMIT']) {
            const frame = server.frames.find((each) => each.startsWith(`${command}\n`));

            expect(headerIn(frame, 'transaction')).toBe('t');
        }
    });

    it('gives back what it answered when it is aborted', async () => {
        const { client, server, delivered } = await subscribed();

        await delivered('m');
        await client.stomp.transaction({ action: 'begin', transaction: 't' });
        await client.stomp.acknowledge({ messageId: 'm', transaction: 't' });
        await client.stomp.transaction({ action: 'abort', transaction: 't' });
        await client.stomp.acknowledge({ messageId: 'm' });

        expect(answersIn(server)).toHaveLength(2);
        expect(server.frames.some((frame) => frame.startsWith('ABORT\n'))).toBe(true);
    });

    it('is refused when its name does not fit the step', async () => {
        const { client, server } = await subscribed();

        await client.stomp.transaction({ action: 'begin', transaction: 't' });

        for (const step of [
            { action: 'begin', transaction: 't' },
            { action: 'commit', transaction: 'other' },
            { action: 'abort', transaction: 'other' },
        ] as const) {
            await expect(client.stomp.transaction(step)).rejects.toMatchObject({
                reason: 'invalid',
            });
        }

        await expect(
            client.stomp.acknowledge({ messageId: 'm', transaction: 'other' }),
        ).rejects.toMatchObject({ reason: 'invalid' });
        expect(server.frames.filter((frame) => /^(?:COMMIT|ABORT)\n/u.test(frame))).toEqual([]);
    });
});
