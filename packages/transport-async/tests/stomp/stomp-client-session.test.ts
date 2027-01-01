import net from 'node:net';

import { describe, expect, it } from 'vitest';

import { serverAnswerOf } from '../../src/client/server-answer.js';
import { socketFailureReasonOf } from '../../src/client/socket-failure-reason.js';
import { STOMP_CREDENTIALS_CLOSE } from '../../src/stomp/stomp-fatal-close.js';
import { StompProtocolError } from '../../src/stomp/stomp-protocol-error.js';
import { closer, listening } from '../support/network-servers.js';
import { accepting, stompBench } from '../support/stomp-bench.js';
import { connectedFrame } from '../support/stomp-server.js';
import { waitFor } from '../support/wait-for.js';

const { broker, watch, opened } = stompBench();

describe('an ERROR', () => {
    it('refusing the credentials is shown with its words and told as such', async () => {
        const server = await broker((_frame, peer) => {
            peer.write('ERROR\nmessage:Bad CONNECT: Access refused\n\nno such user\0');
            peer.hangUp();
        });
        const { client, errors, closes, messages, closed } = watch(server.url);

        client.open();
        await closed();

        expect(serverAnswerOf(errors[0])).toBe('Bad CONNECT: Access refused: no such user');
        expect(closes).toEqual([
            { code: STOMP_CREDENTIALS_CLOSE, reason: 'Bad CONNECT: Access refused' },
        ]);
        expect(messages).toEqual([]);
        expect(errors).toHaveLength(1);
    });

    it('reads the escapes a server writes before agreeing a version, and keeps the rest', async () => {
        const server = await broker((_frame, peer) => {
            peer.write('ERROR\nmessage:Security Error occurred\\c User \\x \\\\n\n\n\0');
            peer.hangUp();
        });
        const { client, errors, closed } = watch(server.url);

        client.open();
        await closed();

        expect(serverAnswerOf(errors[0])).toBe('Security Error occurred: User \\x \\n');
    });

    it('is part of the conversation once open, and its close keeps its words', async () => {
        const server = await broker();
        const { errors, closes, messages, states, closed } = await opened(server.url);

        server.peers[0]?.write('ERROR\nmessage:Access refused\n\n\0');
        server.peers[0]?.hangUp();
        await closed();

        expect(messages).toEqual([
            { kind: 'text', data: 'Access refused', event: 'ERROR', refused: true },
        ]);
        expect(closes).toEqual([{ code: 1006, reason: 'Access refused' }]);
        expect(states).toEqual(['connecting', 'open', 'error', 'closed']);
        expect(errors).toHaveLength(1);
    });

    it('from a server that stays is followed by cutting the line', async () => {
        const server = await broker();
        const { closes, errors, closed } = await opened(server.url);

        // Neither a late frame nor one that cannot be read is a second failure.
        server.peers[0]?.write('ERROR\nmessage:nope\n\n\0MESSAGE\n\n\0MESSAGE\nk:\\x\n\n\0');
        await closed();

        expect(closes[0]?.reason).toBe('nope');
        expect(errors).toHaveLength(1);
    });

    it('is told once when no server answers at the address', async () => {
        const server = net.createServer();
        const port = await listening(server);

        await closer(server)();

        const { client, errors, closes, states, closed } = watch(
            `stomp://127.0.0.1:${String(port)}`,
        );

        client.open();
        await closed();

        expect(socketFailureReasonOf(errors[0])).toBe('refused');
        expect(closes).toEqual([{ code: 1006, reason: '' }]);
        expect(states).toEqual(['connecting', 'error', 'closed']);
    });
});

describe('the beats', () => {
    it('writes them at the pace agreed and cuts a server gone silent', async () => {
        const server = await broker(accepting('1.2', 'heart-beat:20,20\n'));
        const { errors, closed } = await opened(server.url, {
            greeting: { heartbeat: { sendMs: 20, receiveMs: 20 } },
        });

        await closed();

        expect(socketFailureReasonOf(errors[0])).toBe('keepalive');
        expect(server.heard()).toMatch(/\0\n/u);
    });
});

describe('an open connection', () => {
    it('ignores a receipt nobody asked for and passes over beats', async () => {
        const server = await broker((frame, peer) => {
            accepting()(frame, peer);

            if (frame.startsWith('CONNECT\n')) {
                peer.write('\n\nRECEIPT\nreceipt-id:nobody\n\n\0');
            }
        });
        const { client, errors, closed } = await opened(server.url);

        client.close();
        await closed();

        expect(errors).toEqual([]);
    });

    it('fails on a frame it never asked for', async () => {
        const server = await broker();
        const { errors, closed } = await opened(server.url);

        server.peers[0]?.write('CONNECTED\n\n\0');
        await closed();

        expect(errors[0]?.message).toContain('unexpected CONNECTED');
    });

    it('is told when the server cuts it', async () => {
        const server = await broker();
        const { errors, closes, closed } = await opened(server.url);

        server.peers[0]?.cut();
        await closed();

        expect(closes).toEqual([{ code: 1006, reason: '' }]);
        expect(errors).toEqual([]);
    });

    it('refuses a message with no destination', async () => {
        const server = await broker();
        const { client } = await opened(server.url);

        expect(() => {
            client.send('hello');
        }).toThrow(StompProtocolError);
    });
});

describe('closing', () => {
    it('does not wait for ever on a receipt that never comes, nor minds a stray frame', async () => {
        const server = await broker((frame, peer) => {
            peer.write(frame.startsWith('CONNECT\n') ? connectedFrame() : 'CONNECTED\n\n\0');
        });
        const { client, errors, messages, closes, closed } = await opened(server.url);

        client.close();
        client.close();
        await closed();

        expect(closes).toEqual([{ code: 1000, reason: '' }]);
        expect(errors).toEqual([]);
        expect(messages).toEqual([]);
        expect(server.frames.filter((frame) => frame.startsWith('DISCONNECT'))).toHaveLength(1);
    });

    it('still shows what was delivered before the server took the goodbye', async () => {
        const server = await broker((frame, peer) => {
            if (frame.startsWith('CONNECT\n')) {
                peer.write(connectedFrame());

                return;
            }

            peer.write('MESSAGE\ndestination:/queue/a\nmessage-id:m\nsubscription:1\n\nlate\0');
            peer.hangUp();
        });
        const { client, messages, closed } = await opened(server.url);

        client.close();
        await closed();

        expect(messages).toMatchObject([{ event: '/queue/a', data: 'late' }]);
    });

    it('tells the ERROR a server answers its goodbye with', async () => {
        const server = await broker((frame, peer) => {
            peer.write(
                frame.startsWith('CONNECT\n')
                    ? connectedFrame()
                    : 'ERROR\nmessage:Not delivered\n\n\0',
            );
        });
        const { client, errors, messages, closes, closed } = await opened(server.url);

        client.close();
        await closed();

        expect(errors).toHaveLength(1);
        expect(messages.map(({ event }) => event)).toEqual(['ERROR']);
        expect(closes.map(({ reason }) => reason)).toEqual(['Not delivered']);
    });

    it('gives up an attempt in flight with no error', async () => {
        const server = await broker(() => undefined);
        const { client, errors, states, closed } = watch(server.url);

        client.open();
        await waitFor(() => {
            expect(server.frames).toHaveLength(1);
        });
        client.close();
        await closed();

        expect(states).toEqual(['connecting', 'closing', 'closed']);
        expect(errors).toEqual([]);
    });

    it('says nothing once disposed', async () => {
        const server = await broker();
        const { client, states, closes } = await opened(server.url);

        client.dispose();
        await waitFor(() => {
            expect(server.gone()).toBe(1);
        });

        expect(client.state).toBe('closed');
        expect(states).toEqual(['connecting', 'open']);
        expect(closes).toEqual([]);
    });
});
