import { grpcRequestItemSchema } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startSendFixture, type SendFixture } from '../request/support/send-fixture.js';
import { DENIED } from './support/echo-descriptor.js';
import { type EchoServer, startEchoServer } from './support/grpc-server.js';
import type { Reflection } from './support/reflection-service.js';

let fixture: SendFixture;
let server: EchoServer;
const reflection: Reflection = { asked: [] };

beforeEach(async () => {
    reflection.asked = [];
    reflection.delayMs = 0;
    reflection.answer = undefined;
    server = await startEchoServer(reflection);
    fixture = await startSendFixture();
});

afterEach(async () => {
    server.stop();
    await fixture.stop();
});

function sent(method: string, deadlineMs?: number) {
    const grpc = { method, message: '{ "text": "hi" }', deadlineMs };
    const parsed = grpcRequestItemSchema.parse({ name: 'Call', url: server.url, grpc });

    return fixture.sendSaved({ kind: 'grpc', ...parsed });
}

async function codeOf(method: string, deadlineMs?: number): Promise<string> {
    const result = await sent(method, deadlineMs);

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

    it('says why a server would not describe the service of its method', async () => {
        reflection.answer = DENIED;

        await expect(sent('t.Echo/Unary')).resolves.toMatchObject({
            error: { code: 'grpc-reflection', message: 'not for you' },
        });
    });

    it('refuses metadata gRPC writes itself before the server is asked', async () => {
        const grpc = { method: 't.Echo/Unary', message: '{}' };
        const headers = [{ key: 'grpc-timeout', value: '1S', enabled: true }];
        const item = { name: 'Call', url: server.url, grpc, headers };
        const parsed = grpcRequestItemSchema.parse(item);

        await expect(fixture.sendSaved({ kind: 'grpc', ...parsed })).resolves.toMatchObject({
            error: { code: 'grpc-request-invalid' },
        });
        expect(reflection.asked).toEqual([]);
    });

    it('reads the contract in its own time, not in the deadline of the call', async () => {
        reflection.delayMs = 500;

        expect(await codeOf('t.Echo/Unary', 250)).toBe('sent');
    });
});
