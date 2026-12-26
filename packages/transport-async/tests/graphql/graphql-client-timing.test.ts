import { afterEach, describe, expect, it } from 'vitest';

import { KeepaliveExpiredError } from '../../src/client/keepalive-expired-error.js';
import { startScriptedServer, type ScriptedServer } from '../support/graphql-scripted-server.js';
import { watchGraphqlClient, type GraphqlClientWatch } from '../support/graphql-client-watch.js';
import { waitFor } from '../support/wait-for.js';

let scripted: ScriptedServer | undefined;
let watched: GraphqlClientWatch | undefined;

afterEach(async () => {
    watched?.client.dispose();
    await scripted?.close();
    scripted = undefined;
    watched = undefined;
});

/** A modern server that greets back and then says what the test tells it to. */
async function modernServer(
    afterAck: (send: (text: string) => void) => void,
): Promise<ScriptedServer> {
    return startScriptedServer('graphql-transport-ws', (socket) => {
        socket.once('message', () => {
            socket.send('{"type":"connection_ack"}');
            afterAck((text) => {
                socket.send(text);
            });
        });
    });
}

/** A modern server that acknowledges the greeting and answers every ping, as the protocol asks. */
async function answeringServer(): Promise<ScriptedServer> {
    return startScriptedServer('graphql-transport-ws', (socket) => {
        socket.on('message', (data: Buffer) => {
            const text = data.toString('utf8');

            if (text.includes('connection_init')) {
                socket.send('{"type":"connection_ack"}');
            }

            if (text.includes('"ping"')) {
                socket.send('{"type":"pong"}');
            }
        });
    });
}

describe('the greeting of a GraphQL socket', () => {
    /** The time the server has to acknowledge is the only clock here, so it is the subject. */
    it('closes with the acknowledgement timeout when the server never acknowledges', async () => {
        scripted = await startScriptedServer('graphql-transport-ws', () => undefined);
        watched = watchGraphqlClient(scripted.url, { ackTimeoutMs: 50 }); // timing-policy: the ack deadline is the rule under test
        watched.client.open();

        await waitFor(() => {
            expect(watched?.closes).toEqual([
                { code: 4504, reason: 'Connection acknowledgement timeout' },
            ]);
        });

        expect(watched.states).toEqual(['connecting', 'closing', 'closed']);
    });

    /** The close was asked for between the greeting and its answer: the answer does not reopen it. */
    it('stays closing when the acknowledgement lands after the close was asked for', async () => {
        scripted = await modernServer(() => undefined);
        watched = watchGraphqlClient(
            scripted.url,
            { keepalive: { intervalMs: 20, pongTimeoutMs: 1_000 } }, // timing-policy: a ping would show the socket was taken as open
            (client) => {
                client.close();
            },
        );
        watched.client.open();

        await waitFor(() => {
            expect(watched?.states.at(-1)).toBe('closed');
        });

        expect(watched.states).toEqual(['connecting', 'closing', 'closed']);
        expect(scripted.received()).toEqual(['{"type":"connection_init"}']);
    });

    it('does not close a socket that was acknowledged in time', async () => {
        scripted = await modernServer(() => undefined);
        watched = watchGraphqlClient(scripted.url, { ackTimeoutMs: 100 }); // timing-policy: the ack deadline is the rule under test
        watched.client.open();
        await waitFor(() => {
            expect(watched?.client.state).toBe('open');
        });

        await new Promise((resolve) => setTimeout(resolve, 200)); // timing-policy: past the deadline, nothing must have closed it

        expect(watched.closes).toEqual([]);
    });
});

describe('the pings of a GraphQL socket', () => {
    it('answers the ping of the server with a pong at once', async () => {
        scripted = await modernServer((send) => {
            send('{"type":"ping"}');
        });
        watched = watchGraphqlClient(scripted.url);
        watched.client.open();

        await waitFor(() => {
            expect(scripted?.received()).toContain('{"type":"pong"}');
        });

        expect(watched.sent.map((frame) => frame.graphql.kind)).toEqual(['init', 'pong']);
    });

    /** The ping of a server can land after the close was asked for: the answer has nowhere to go. */
    it('says nothing to a ping that arrives once it is closing', async () => {
        scripted = await startScriptedServer('graphql-transport-ws', (socket) => {
            socket.on('message', (data: Buffer) => {
                const text = data.toString('utf8');

                socket.send(
                    text.includes('connection_init')
                        ? '{"type":"connection_ack"}'
                        : '{"type":"ping"}',
                );
            });
        });
        watched = watchGraphqlClient(scripted.url);
        watched.client.open();
        await waitFor(() => {
            expect(watched?.client.state).toBe('open');
        });

        watched.client.send('ping me');
        watched.client.close();
        await waitFor(() => {
            expect(watched?.closes).toHaveLength(1);
        });

        expect(
            watched.messages.map((frame) => frame.kind === 'text' && frame.graphql?.kind),
        ).toEqual(['ack', 'ping']);
        expect(watched.sent.map((frame) => frame.graphql.kind)).toEqual(['init']);
        expect(watched.errors).toEqual([]);
    });

    it('pings with the protocol when the keepalive is on, and stops once closed', async () => {
        scripted = await answeringServer();
        watched = watchGraphqlClient(scripted.url, {
            keepalive: { intervalMs: 20, pongTimeoutMs: 1_000 }, // timing-policy: the ping period is the rule under test
        });
        watched.client.open();

        await waitFor(() => {
            expect(
                scripted?.received().filter((frame) => frame === '{"type":"ping"}'),
            ).toHaveLength(2);
        });

        expect(watched.closes).toEqual([]);
        expect(watched.sent.map((frame) => frame.graphql.kind)).toContain('ping');

        watched.client.close();
        await waitFor(() => {
            expect(watched?.states.at(-1)).toBe('closed');
        });

        const seen = scripted.received().length;

        await new Promise((resolve) => setTimeout(resolve, 80)); // timing-policy: a ping after the close would arrive within a few periods

        expect(scripted.received()).toHaveLength(seen);
    });

    it('takes the line for dropped when a ping goes unanswered', async () => {
        scripted = await modernServer(() => undefined);
        watched = watchGraphqlClient(scripted.url, {
            keepalive: { intervalMs: 20, pongTimeoutMs: 40 }, // timing-policy: the pong deadline is the rule under test
        });
        watched.client.open();

        await waitFor(() => {
            expect(watched?.closes).toHaveLength(1);
        });

        expect(watched.errors).toEqual([expect.any(KeepaliveExpiredError)]);
        expect(watched.closes[0]?.code).toBe(1006);
        expect(watched.states.at(-1)).toBe('closed');
    });

    it('never pings on its own unless the keepalive is on', async () => {
        scripted = await modernServer(() => undefined);
        watched = watchGraphqlClient(scripted.url);
        watched.client.open();
        await waitFor(() => {
            expect(watched?.client.state).toBe('open');
        });

        watched.client.close();
        await waitFor(() => {
            expect(watched?.states.at(-1)).toBe('closed');
        });

        expect(scripted.received()).toEqual(['{"type":"connection_init"}']);
    });
});
