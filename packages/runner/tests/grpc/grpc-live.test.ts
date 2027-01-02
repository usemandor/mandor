import type { MethodKind } from '@mandor/grpc';
import { describe, expect, it } from 'vitest';

import type { NetworkFor } from '../../src/network/network-for.js';
import { GrpcBody } from '../../src/grpc/grpc-body.js';
import { grpcConnectionOf } from '../../src/grpc/grpc-connection-of.js';
import { grpcLiveOf } from '../../src/grpc/grpc-live.js';
import { SHAPE_OF_KIND } from '../../src/grpc/grpc-shape.js';
import { GrpcTranscript } from '../../src/grpc/grpc-transcript.js';
import type { LiveAnswer } from '../../src/request/live-answer.js';
import { TRANSPORT } from '../request/support/send-fixture.js';

/** A window watching: what it was told, in the order it was told. */
function watcher() {
    const told: unknown[] = [];
    const live: LiveAnswer = {
        head: ({ status, bodyType }) => told.push({ status, bodyType }),
        events: ({ events }) => told.push(...events),
        oversized: () => told.push('oversized'),
    };

    return { told, live };
}

function shapeOf(kind: MethodKind) {
    const shape = SHAPE_OF_KIND[kind];

    if (shape === undefined) {
        throw new Error(`no shape for ${kind}`);
    }

    return shape;
}

function noSpill(): Promise<never> {
    return Promise.reject(new Error('nothing this small is spilled'));
}

describe('the list of a gRPC stream as it arrives', () => {
    const END = { kind: 'end', code: 5, name: 'NOT_FOUND', message: 'gone' } as const;

    async function heard(shape: 'unary' | 'server') {
        const { told, live } = watcher();
        const transcript = new GrpcTranscript({
            shape: shapeOf(shape),
            body: new GrpcBody(1_000, noSpill),
            live: grpcLiveOf(live, 'http://localhost:1'),
            maxBytes: undefined,
            cancel: () => undefined,
        });

        await transcript.take({ kind: 'metadata', metadata: [] });
        await transcript.take({ kind: 'message', size: 7, json: { text: 'hi' } });
        await transcript.take({ ...END, trailers: [], details: [], source: 'server' });

        return told;
    }

    it('opens with no status, then lists each message and the refusal', async () => {
        expect(await heard('server')).toEqual([
            { status: 0, bodyType: 'text/event-stream' },
            { data: '{"text":"hi"}' },
            expect.objectContaining({ event: 'status' }),
        ]);
    });

    it('says nothing of a unary answer until it is whole', async () => {
        expect(await heard('unary')).toEqual([]);
    });

    it('does not push a message too long to be listed', () => {
        const { told, live } = watcher();

        grpcLiveOf(live, 'http://localhost:1').heard(1, { data: '' }, Number.MAX_SAFE_INTEGER);

        expect(told).toEqual(['oversized']);
    });
});

describe('how a call reaches its server', () => {
    const wire = {
        url: 'grpcs://api.test:443',
        headers: [['x-key', 'v'] satisfies [string, string]],
        tls: { verify: true },
    };

    it('asks the network for the url it dials and obeys what it says', async () => {
        const asked: string[] = [];
        const network: NetworkFor = (url) => {
            asked.push(url);

            return Promise.resolve({ tls: {}, insecure: true });
        };

        const call = { method: 't.Echo/Unary', message: '', authority: 'other' };
        const connection = await grpcConnectionOf(
            { networkFor: network, transport: TRANSPORT },
            { wire, call, maxReceiveBytes: 10 },
        );

        expect(asked).toEqual(['grpcs://api.test:443']);
        expect(connection).toMatchObject({
            url: 'grpcs://api.test:443',
            metadata: [{ key: 'x-key', value: 'v' }],
            tls: { verify: false },
            authority: 'other',
            maxReceiveBytes: 10,
        });
    });
});
