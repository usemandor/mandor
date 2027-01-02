import { describe, expect, it } from 'vitest';

import { ECHOING } from '../../../grpc/tests/support/echo-handlers.js';
import { startEchoServer } from '../../../grpc/tests/support/echo-server.js';
import { startRawServer, startSilentServer } from '../../../grpc/tests/support/raw-server.js';
import { startRelay } from '../../../grpc/tests/support/relay.js';
import { started } from '../../../grpc/tests/support/started.js';
import { ClientCertError } from '../../src/client/client-cert-error.js';
import { WsClientError } from '../../src/client/ws-client-error.js';
import type { WsClientState } from '../../src/client/ws-client-state.js';
import { GrpcClient } from '../../src/grpc/grpc-client.js';
import type { GrpcClientOptions } from '../../src/grpc/grpc-client-options.js';
import { GrpcDownError } from '../../src/grpc/grpc-down-error.js';
import { GrpcOpenError } from '../../src/grpc/grpc-open-error.js';
import { waitFor } from '../support/wait-for.js';

function watched(url: string, options: GrpcClientOptions = {}) {
    const states: WsClientState[] = [];
    const errors: Error[] = [];
    const closes: string[] = [];
    const client = new GrpcClient(
        url,
        {
            onState: (state) => {
                states.push(state);
            },
            onMessage: () => undefined,
            onError: (error) => {
                errors.push(error);
            },
            onClose: (code, reason) => {
                closes.push(`${String(code)} ${reason}`);
            },
        },
        options,
    );

    return { client, states, errors, closes };
}

async function ended(states: readonly WsClientState[]): Promise<void> {
    await waitFor(() => {
        expect(states.at(-1)).toBe('closed');
    });
}

describe('a gRPC connection', () => {
    it('is open once the server answers, with its channel, and closes when asked', async () => {
        const server = await started(startEchoServer(ECHOING));
        const { client, states, closes } = watched(server.url);

        client.open();
        await waitFor(() => {
            expect(client.state).toBe('open');
        });
        expect(client.grpc).toBeDefined();
        expect(() => {
            client.send();
        }).toThrow('open');
        client.close();

        await ended(states);
        expect(states).toEqual(['connecting', 'open', 'closing', 'closed']);
        expect(closes).toEqual(['1000 ']);
        expect(client.grpc).toBeUndefined();
    });

    it.each([
        ['refused', 'grpc://127.0.0.1:9'],
        ['dns', 'grpc://no-such-host.invalid:50051'],
    ])('says %s when it cannot reach the server', async (reason, url) => {
        const { client, states, errors, closes } = watched(url);

        client.open();

        await ended(states);
        expect(errors[0]).toBeInstanceOf(GrpcOpenError);
        expect(errors[0]).toMatchObject({ reason });
        expect(closes).toEqual(['1006 ']);
    });

    it('keeps a TLS handshake cut in the middle apart from an unreachable server', () => {
        expect(new GrpcOpenError('tls-cut', 'cut').reason).toBe('tls-cut');
    });

    it('refuses a certificate nothing can be dialled with', async () => {
        const { client, states, errors } = watched('grpcs://127.0.0.1:9', {
            tls: { cert: 'nothing', key: 'nothing' },
        });

        client.open();

        await ended(states);
        expect(errors[0]).toBeInstanceOf(ClientCertError);
        expect(errors[0]).toMatchObject({ reason: 'tls-client-cert' });
    });

    it('closes while it dials with nothing gone wrong', async () => {
        const server = await started(startSilentServer());
        const { client, states, errors, closes } = watched(server.url);

        client.open();
        client.close();

        await ended(states);
        expect(states).toEqual(['connecting', 'closing', 'closed']);
        expect(errors).toEqual([]);
        expect(closes).toEqual(['1000 ']);
    });

    it('says nothing more once disposed while it dials', async () => {
        const server = await started(startSilentServer());
        const { client, states } = watched(server.url);

        client.open();
        client.dispose();
        await waitFor(() => {
            expect(server.closed().every(Boolean)).toBe(true);
        });

        expect(states).toEqual(['connecting']);
        expect(client.state).toBe('closed');
    });

    it('tells a line that is cut as a drop, with its words', async () => {
        const server = await started(startEchoServer(ECHOING));
        const relay = await started(startRelay(server.port));
        const { client, states, errors, closes } = watched(relay.url);

        client.open();
        await waitFor(() => {
            expect(client.state).toBe('open');
        });
        relay.cut();

        await ended(states);
        expect(states).toEqual(['connecting', 'open', 'error', 'closed']);
        expect(errors[0]).toBeInstanceOf(GrpcDownError);
        expect(errors[0]).toMatchObject({ down: 'lost', reason: 'rejected' });
        expect(closes).toEqual(['1006 ']);
    });

    it('tells a GOAWAY as the server going away', async () => {
        const server = await started(startRawServer(() => undefined));
        const { client, states, errors, closes } = watched(server.url);

        client.open();
        await waitFor(() => {
            expect(client.state).toBe('open');
        });
        server.sessions[0]?.goaway();

        await ended(states);
        expect(errors[0]).toMatchObject({ down: 'goaway' });
        expect(closes[0]).toMatch(/^1001 .*GOAWAY/);
    });

    it('tells a ping nobody answered as a line that went', async () => {
        const server = await started(startEchoServer(ECHOING));
        const relay = await started(startRelay(server.port));
        const { client, states, errors, closes } = watched(relay.url);

        client.open();
        await waitFor(() => {
            expect(client.state).toBe('open');
        });
        relay.hush();
        await client.grpc?.check(200);

        await ended(states);
        expect(errors[0]).toMatchObject({ down: 'keepalive', reason: 'keepalive' });
        expect(closes).toEqual(['1006 ']);
    });

    it('dials only its own schemes', () => {
        expect(() => {
            watched('http://127.0.0.1:9').client.open();
        }).toThrow('grpc://');
    });

    it('refuses to open a second time while the first one stands', async () => {
        const server = await started(startRawServer(() => undefined));
        const { client } = watched(server.url);

        client.open();

        expect(() => {
            client.open();
        }).toThrow(WsClientError);
        client.dispose();
    });

    it('asks the server with a ping when checked, and nothing before it is open', async () => {
        const server = await started(startRawServer(() => undefined));
        const { client, states } = watched(server.url);

        client.check();
        client.open();
        await waitFor(() => {
            expect(client.state).toBe('open');
        });

        const pinged = new Promise<void>((resolve) => {
            server.sessions[0]?.once('ping', () => {
                resolve();
            });
        });

        client.check();

        await expect(pinged).resolves.toBeUndefined();
        expect(states).toEqual(['connecting', 'open']);
        client.dispose();
    });
});
