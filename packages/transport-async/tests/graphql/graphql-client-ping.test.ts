import { afterEach, describe, expect, it } from 'vitest';

import { DEEP_JSON } from '../support/deep-json.js';
import { frameOf } from '../support/graphql-frame.js';
import { watchGraphqlClient, type GraphqlClientWatch } from '../support/graphql-client-watch.js';
import { startScriptedServer, type ScriptedServer } from '../support/graphql-scripted-server.js';
import { waitFor } from '../support/wait-for.js';

let scripted: ScriptedServer | undefined;
let watched: GraphqlClientWatch | undefined;

afterEach(async () => {
    watched?.client.dispose();
    await scripted?.close();
    scripted = undefined;
    watched = undefined;
});

/** The pong a client writes back to this ping of a server that acknowledged it. */
async function pongTo(ping: string): Promise<string> {
    const server = await startScriptedServer('graphql-transport-ws', (socket) => {
        socket.on('message', (data: Buffer) => {
            if (frameOf(data.toString('utf8')).type === 'connection_init') {
                socket.send('{"type":"connection_ack"}');
                socket.send(ping);
            }
        });
    });

    scripted = server;
    watched = watchGraphqlClient(server.url);
    watched.client.open();
    await waitFor(() => {
        expect(server.received()).toHaveLength(2);
    });

    return server.received()[1] ?? '';
}

describe('the pong of a GraphQL socket', () => {
    it.each(['{"at":7}', '{"at":12345678901234567890,"rate":1.0}', DEEP_JSON])(
        'gives the payload of the ping back as it came: %#',
        async (payload) => {
            await expect(pongTo(`{"type":"ping","payload":${payload}}`)).resolves.toBe(
                `{"type":"pong","payload":${payload}}`,
            );
        },
    );

    it('says no payload when the ping had none', async () => {
        await expect(pongTo('{"type":"ping"}')).resolves.toBe('{"type":"pong"}');
    });
});

describe('asking a GraphQL socket whether it is there', () => {
    it('sends no ping before the server acknowledged the greeting', async () => {
        scripted = await startScriptedServer('graphql-transport-ws', () => undefined);
        watched = watchGraphqlClient(scripted.url);
        watched.client.open();
        await waitFor(() => {
            expect(scripted?.received()).toHaveLength(1);
        });

        watched.client.check();
        // A marker sent behind it: once it arrived, whatever the check wrote has too.
        watched.client.send('{"type":"marker"}');
        await waitFor(() => {
            expect(scripted?.received()).toContain('{"type":"marker"}');
        });

        expect(scripted.received()).toHaveLength(2);
    });
});
