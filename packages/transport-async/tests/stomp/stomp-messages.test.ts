import { describe, expect, it } from 'vitest';

import {
    accepting,
    confirming,
    headerIn,
    messageFrame,
    stompBench,
} from '../support/stomp-bench.js';
import type { StompTestServer } from '../support/stomp-server.js';
import { waitFor } from '../support/wait-for.js';

const { broker, opened } = stompBench();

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
