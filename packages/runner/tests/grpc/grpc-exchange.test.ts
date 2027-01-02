import { loadProtoContract } from '@mandor/grpc';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GrpcBody } from '../../src/grpc/grpc-body.js';
import { grpcExchange } from '../../src/grpc/grpc-exchange.js';
import { methodNamed } from '../../src/grpc/grpc-method-of.js';
import { SHAPE_OF_KIND } from '../../src/grpc/grpc-shape.js';
import { type EchoServer, PROTO, startEchoServer } from './support/grpc-server.js';

let server: EchoServer;

afterEach(() => {
    server.stop();
});

describe('the exchange of a gRPC call', () => {
    it('ends one cancelled while it was being dialled, and sends it nothing', async () => {
        server = await startEchoServer();

        const contract = await loadProtoContract([{ path: 'echo.proto', text: PROTO }]);
        const shape = SHAPE_OF_KIND.unary;

        if (shape === undefined) {
            throw new Error('a unary call is sent');
        }

        const body = new GrpcBody(1_000_000, () => Promise.reject(new Error('unused')));
        const transcript = await grpcExchange({
            call: {
                url: `grpc://${server.url}`,
                metadata: [],
                tls: { verify: true },
                maxReceiveBytes: 1_000_000,
                contract,
                method: methodNamed(contract, 't.Echo/Unary'),
            },
            message: '{}',
            transcript: {
                shape,
                body,
                live: { open: vi.fn(), heard: vi.fn() },
                maxBytes: undefined,
            },
            signal: AbortSignal.abort(),
        });

        await expect(transcript.ended).resolves.toMatchObject({ code: 1, source: 'client' });
        expect(server.heard).toEqual([]);
    });
});
