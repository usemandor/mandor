import { createServer, type Http2Server, type ServerHttp2Stream } from 'node:http2';
import type { AddressInfo } from 'node:net';

import { writeGrpcDefinition } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { grpcRequestItemSchema } from '@mandor/schema';

import { startSendFixture, type SendFixture } from '../request/support/send-fixture.js';
import { PROTO } from './support/grpc-server.js';

/** `{ text: 'a' }`, behind the five bytes gRPC puts before a message. */
const MESSAGE = Buffer.from([0, 0, 0, 0, 3, 0x0a, 0x01, 0x61]);

let fixture: SendFixture;
let server: Http2Server;
let definition: string;

beforeEach(async () => {
    fixture = await startSendFixture();

    const files = [{ path: 'echo.proto', text: PROTO }];
    const written = await writeGrpcDefinition(fixture.root, 'payments', { name: 'Echo', files });

    definition = written.id;
});

afterEach(async () => {
    server.close();
    await fixture.stop();
});

/** Answers OK with this many messages, which no correct gRPC server does to a unary method. */
async function answering(messages: number): Promise<string> {
    server = createServer();
    server.on('stream', (stream: ServerHttp2Stream) => {
        stream.respond(
            { ':status': 200, 'content-type': 'application/grpc' },
            { waitForTrailers: true },
        );
        stream.on('wantTrailers', () => {
            stream.sendTrailers({ 'grpc-status': '0' });
        });
        stream.end(Buffer.concat(Array.from({ length: messages }, () => MESSAGE)));
    });

    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });

    return `127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

async function sentTo(url: string) {
    const grpc = { method: 't.Echo/Unary', message: '{}', definition };
    const parsed = grpcRequestItemSchema.parse({ name: 'Call', url, grpc });
    const result = await fixture.sendSaved({ kind: 'grpc', ...parsed });

    if (!result.ok) {
        throw new Error(`${result.error.code}: ${result.error.message}`);
    }

    const { body } = result.value;
    const text = body?.kind === 'inline' && body.encoding === 'utf8' ? body.text : '';

    return { status: result.value.status, headers: result.value.headers, text };
}

describe('an OK answer with another count of messages than one', () => {
    it('is an answer with the status of this end, after the messages that came', async () => {
        const answer = await sentTo(await answering(2));

        expect(answer.status).toBe(12);
        expect(JSON.parse(answer.text)).toMatchObject([
            { text: 'a' },
            { text: 'a' },
            {
                code: 12,
                status: 'UNIMPLEMENTED',
                message:
                    'The server answered OK with 2 messages; this method answers with exactly one',
            },
        ]);
        expect(answer.headers.map(([name]) => name)).not.toContain('grpc-status');
    });

    it('says there was no message when none came', async () => {
        const answer = await sentTo(await answering(0));

        expect(answer.status).toBe(12);
        expect(JSON.parse(answer.text)).toMatchObject({
            message: 'The server answered OK with no message; this method answers with exactly one',
        });
    });
});
