import { grpcRequestItemSchema } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startSendFixture, type SendFixture } from '../request/support/send-fixture.js';
import { type EchoServer, startEchoServer } from './support/grpc-server.js';

let fixture: SendFixture;
let server: EchoServer;
const reflection = { asked: [] as string[], delayMs: 0 };

beforeEach(async () => {
    reflection.asked = [];
    reflection.delayMs = 0;
    server = await startEchoServer(reflection);
    fixture = await startSendFixture();
});

afterEach(async () => {
    server.stop();
    await fixture.stop();
});

async function codeOf(method: string, deadlineMs?: number): Promise<string> {
    const grpc = { method, message: '{ "text": "hi" }', deadlineMs };
    const parsed = grpcRequestItemSchema.parse({ name: 'Call', url: server.url, grpc });
    const result = await fixture.sendSaved({ kind: 'grpc', ...parsed });

    return result.ok ? 'sent' : result.error.code;
}

describe('sending a request its server describes', () => {
    it('asks for the service of its method alone, never for the list', async () => {
        expect(await codeOf('t.Echo/Unary')).toBe('sent');
        expect(reflection.asked).toEqual(['t.Echo']);
    });

    it('says there is no such method when the server does not know its service', async () => {
        expect(await codeOf('t.Ghost/Unary')).toBe('grpc-method');
        expect(reflection.asked).toEqual(['t.Ghost']);
    });

    it('reads the contract in its own time, not in the deadline of the call', async () => {
        reflection.delayMs = 500;

        expect(await codeOf('t.Echo/Unary', 250)).toBe('sent');
    });
});
