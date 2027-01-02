import { describe, expect, it } from 'vitest';

import { StompChannel } from '../../src/stomp/stomp-channel.js';
import { connectFrameOf } from '../../src/stomp/stomp-greeting.js';
import { connectedFrame, startStompServer } from '../support/stomp-server.js';
import { waitFor } from '../support/wait-for.js';

describe('the frames over a line', () => {
    it('writes the CONNECT as written, and what follows as the version agreed says', async () => {
        const server = await startStompServer('tcp', (frame, peer) => {
            if (frame.startsWith('CONNECT\n')) {
                peer.write(connectedFrame('1.2'));
            }
        });
        const url = new URL(server.url);
        const channel = new StompChannel(
            url,
            connectFrameOf(url, { login: 'a\\b' }),
            {},
            {
                onFrame: (frame) => {
                    channel.agree(frame);
                    channel.write({
                        command: 'SEND',
                        headers: [['k', 'a\rb']],
                        body: new Uint8Array(),
                    });
                },
                onError: () => undefined,
                onFault: () => undefined,
                onClose: () => undefined,
            },
        );

        await waitFor(() => {
            expect(server.frames).toHaveLength(2);
        });
        channel.dispose();
        await server.close();

        expect(server.frames[0]).toContain('login:a\\b\n');
        expect(server.frames[1]).toBe('SEND\nk:a\\rb\n\n');
    });
});
