import { describe, expect, it } from 'vitest';

import { SubscriptionError } from '../../src/client/subscription-error.js';
import { UnsendableValueError } from '../../src/client/unsendable-value-error.js';
import {
    accepting,
    confirming,
    headerIn,
    messageFrame,
    refusing,
    stompBench,
} from '../support/stomp-bench.js';
import type { StompTestServer } from '../support/stomp-server.js';
import { waitFor } from '../support/wait-for.js';

const { broker, watch, opened } = stompBench();

function subscriptionsOf({ client }: Awaited<ReturnType<typeof opened>>) {
    return client.subscriptions;
}

async function framesOf(server: StompTestServer, command: string, count = 1): Promise<string[]> {
    let found: string[] = [];

    await waitFor(() => {
        found = server.frames.filter((frame) => frame.startsWith(`${command}\n`));
        expect(found.length).toBeGreaterThanOrEqual(count);
    });

    return found;
}

describe('subscribing', () => {
    it('counts as subscribed once the receipt arrives', async () => {
        const server = await broker(confirming());
        const watched = await opened(server.url);

        await expect(
            subscriptionsOf(watched).subscribe({
                destination: '/topic/a',
                stomp: { ack: 'client', headers: [['selector', 'x > 1']] },
            }),
        ).resolves.toEqual({ stomp: { id: expect.any(Number) as number } });

        const [frame] = await framesOf(server, 'SUBSCRIBE');

        expect(headerIn(frame, 'destination')).toBe('/topic/a');
        expect(headerIn(frame, 'ack')).toBe('client');
        expect(headerIn(frame, 'selector')).toBe('x > 1');
        expect(headerIn(frame, 'id')).toMatch(/^\d+$/u);
    });

    it('is said unconfirmed by a server that sends no receipt', async () => {
        const server = await broker(accepting());
        const watched = await opened(server.url, { answerTimeoutMs: 30 });

        await expect(
            subscriptionsOf(watched).subscribe({ destination: '/queue/a' }),
        ).resolves.toEqual({
            stomp: { id: expect.any(Number) as number },
            unconfirmed: true,
        });
        expect(headerIn((await framesOf(server, 'SUBSCRIBE'))[0], 'ack')).toBe('auto');
    });

    it('counts as subscribed once a message of it arrives, receipt or none', async () => {
        const server = await broker((frame, peer) => {
            accepting()(frame, peer);

            if (frame.startsWith('SUBSCRIBE\n')) {
                const id = headerIn(frame, 'id') ?? '';

                peer.write(messageFrame([`subscription:${id}`, 'destination:/topic/a']));
            }
        });
        const watched = await opened(server.url, { answerTimeoutMs: 2_000 });

        await expect(
            subscriptionsOf(watched).subscribe({ destination: '/topic/a' }),
        ).resolves.toEqual({ stomp: { id: expect.any(Number) as number } });
    });

    it('is not confirmed by a message of another subscription, or of none', async () => {
        const server = await broker((frame, peer) => {
            accepting()(frame, peer);

            if (frame.startsWith('SUBSCRIBE\n')) {
                peer.write(messageFrame(['subscription:999999', 'destination:/topic/a']));
                peer.write(messageFrame(['destination:/topic/a']));
            }
        });
        const watched = await opened(server.url, { answerTimeoutMs: 30 });

        await expect(
            subscriptionsOf(watched).subscribe({ destination: '/topic/a' }),
        ).resolves.toEqual({
            stomp: { id: expect.any(Number) as number },
            unconfirmed: true,
        });
    });

    it('is refused by the ERROR that names it, and the rest are left unknown', async () => {
        const server = await broker((frame, peer) => {
            accepting()(frame, peer);

            if (headerIn(frame, 'destination') === '/queue/forbidden') {
                peer.write(
                    `ERROR\nreceipt-id:${headerIn(frame, 'receipt') ?? ''}\nmessage:not allowed\n\n\0`,
                );
                peer.hangUp();
            }
        });
        const watched = await opened(server.url);
        const other = subscriptionsOf(watched).subscribe({ destination: '/queue/other' });
        const forbidden = subscriptionsOf(watched).subscribe({ destination: '/queue/forbidden' });

        await expect(forbidden).rejects.toMatchObject({
            reason: 'refused',
            message: 'not allowed',
        });
        await expect(other).rejects.toMatchObject({ reason: 'connection-lost' });
    });

    it('keeps the words of an ERROR that names no receipt, without calling it refused', async () => {
        const server = await broker((frame, peer) => {
            accepting()(frame, peer);

            if (frame.startsWith('SUBSCRIBE\n')) {
                peer.write("ERROR\nmessage:not_found\n\nno exchange 'nowhere'\0");
                peer.hangUp();
            }
        });
        const watched = await opened(server.url);
        const asked = subscriptionsOf(watched).subscribe({ destination: '/exchange/nowhere' });

        await expect(asked).rejects.toMatchObject({ reason: 'connection-lost' });
        await expect(asked).rejects.toThrow("no exchange 'nowhere'");
    });

    it('is unknown when the line goes before the answer', async () => {
        const server = await broker(accepting());
        const watched = await opened(server.url);
        const first = subscriptionsOf(watched).subscribe({ destination: '/queue/a' });
        const again = subscriptionsOf(watched).subscribe({ destination: '/queue/a' });

        await framesOf(server, 'SUBSCRIBE', 2);
        server.peers[0]?.cut();

        await expect(first).rejects.toMatchObject({ reason: 'connection-lost' });
        await expect(again).rejects.toMatchObject({ reason: 'connection-lost' });
    });

    it('refuses what cannot be asked: no destination, no line, a header with a NUL', async () => {
        const server = await broker(accepting());
        const idle = watch(server.url);
        const subscriptions = idle.client.subscriptions;

        await expect(subscriptions.subscribe({ destination: '/q' })).rejects.toMatchObject({
            reason: 'connection-lost',
        });

        const watched = await opened(server.url);

        await expect(
            subscriptionsOf(watched).subscribe({ destination: '' }),
        ).rejects.toBeInstanceOf(SubscriptionError);
        await expect(
            subscriptionsOf(watched).subscribe({
                destination: '/q',
                stomp: { headers: [['a', '\0']] },
            }),
        ).rejects.toBeInstanceOf(UnsendableValueError);
    });

    it('ends the one it had when a destination is asked for again', async () => {
        const server = await broker(confirming());
        const watched = await opened(server.url);

        await subscriptionsOf(watched).subscribe({ destination: '/topic/a' });
        await subscriptionsOf(watched).subscribe({ destination: '/topic/a' });

        const [first] = await framesOf(server, 'SUBSCRIBE', 2);
        const [ended] = await framesOf(server, 'UNSUBSCRIBE');

        expect(headerIn(ended, 'id')).toBe(headerIn(first, 'id'));
    });
});

describe('unsubscribing', () => {
    it('ends with the receipt', async () => {
        const server = await broker(confirming());
        const watched = await opened(server.url);

        await subscriptionsOf(watched).subscribe({ destination: '/topic/a' });
        await expect(subscriptionsOf(watched).unsubscribe('/topic/a')).resolves.toBeUndefined();

        const [asked] = await framesOf(server, 'SUBSCRIBE');
        const [ended] = await framesOf(server, 'UNSUBSCRIBE');

        expect(headerIn(ended, 'id')).toBe(headerIn(asked, 'id'));
        await expect(subscriptionsOf(watched).unsubscribe('/topic/a')).rejects.toMatchObject({
            reason: 'invalid',
        });
    });

    it('is not said done without one', async () => {
        const server = await broker(accepting());
        const watched = await opened(server.url, { answerTimeoutMs: 30 });

        await subscriptionsOf(watched).subscribe({ destination: '/topic/a' });

        await expect(subscriptionsOf(watched).unsubscribe('/topic/a')).rejects.toMatchObject({
            reason: 'timeout',
        });
    });

    it('is told as refused by the ERROR that names it', async () => {
        const server = await broker(refusing('UNSUBSCRIBE', 'no such subscription'));
        const watched = await opened(server.url, { answerTimeoutMs: 30 });

        await subscriptionsOf(watched).subscribe({ destination: '/topic/a' });

        await expect(subscriptionsOf(watched).unsubscribe('/topic/a')).rejects.toMatchObject({
            reason: 'refused',
            message: 'no such subscription',
        });
    });
});

describe('a message', () => {
    it('arrives with its destination, id, subscription and headers', async () => {
        const server = await broker(confirming());
        const watched = await opened(server.url);

        await subscriptionsOf(watched).subscribe({ destination: '/queue/a' });

        const id = headerIn((await framesOf(server, 'SUBSCRIBE'))[0], 'id') ?? '';

        server.peers[0]?.write(
            messageFrame([
                `subscription:${id}`,
                'message-id:m-1',
                'destination:/queue/a',
                'content-type:text/plain',
                'redelivered:true',
                'k:a\\cb\\nc',
            ]),
        );
        await waitFor(() => {
            expect(watched.messages).toHaveLength(1);
        });

        expect(watched.messages[0]).toMatchObject({
            kind: 'text',
            data: 'hi',
            event: '/queue/a',
            eventId: 'm-1',
            dup: true,
            properties: { contentType: 'text/plain', subscriptionIds: [Number(id)] },
        });
        expect(watched.messages[0]?.properties?.userProperties).toContainEqual(['k', 'a:b\nc']);
    });

    it('says what its subscription asked for, whatever destination the message names', async () => {
        const server = await broker(accepting());
        const watched = await opened(server.url, { answerTimeoutMs: 30 });

        await subscriptionsOf(watched).subscribe({ destination: '/topic/a.*' });

        const id = headerIn((await framesOf(server, 'SUBSCRIBE'))[0], 'id') ?? '';

        server.peers[0]?.write(
            messageFrame([`subscription:${id}`, 'message-id:m', 'destination:/topic/a.b']),
        );
        await waitFor(() => {
            expect(watched.messages).toHaveLength(1);
        });

        expect(watched.messages[0]).toMatchObject({
            event: '/topic/a.b',
            subscribedTo: '/topic/a.*',
        });
    });

    it('keeps bytes that are not text, and claims nothing the frame did not say', async () => {
        const server = await broker(accepting());
        const watched = await opened(server.url);

        server.peers[0]?.write('MESSAGE\ncontent-length:3\n\n');
        server.peers[0]?.write(new Uint8Array([255, 0, 254, 0]));
        await waitFor(() => {
            expect(watched.messages).toHaveLength(1);
        });

        expect(watched.messages[0]).toEqual({
            kind: 'binary',
            data: new Uint8Array([255, 0, 254]),
            event: undefined,
            properties: { userProperties: [['content-length', '3']] },
        });
    });

    it('that the server delivers before it takes the goodbye is still told', async () => {
        const server = await broker((frame, peer) => {
            if (frame.startsWith('DISCONNECT\n')) {
                peer.write(messageFrame(['message-id:late', 'destination:/q']));
            }

            accepting()(frame, peer);
        });
        const watched = await opened(server.url);

        watched.client.close();
        await watched.closed();

        expect(watched.messages).toMatchObject([{ eventId: 'late' }]);
    });
});
