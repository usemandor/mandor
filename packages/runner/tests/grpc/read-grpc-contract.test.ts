import { createSendableItem, httpSendOf } from '@mandor/schema';

import { writeGrpcDefinition } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readGrpcContract } from '../../src/grpc/read-grpc-contract.js';
import { contextOf, inputOf, SIGNAL } from '../request/support/dispatch-fixture.js';
import { startSendFixture, type SendFixture } from '../request/support/send-fixture.js';
import { type EchoServer, PROTO, startEchoServer } from './support/grpc-server.js';

let fixture: SendFixture;
let server: EchoServer;
let definition: string;

beforeEach(async () => {
    server = await startEchoServer();
    fixture = await startSendFixture();

    const files = [{ path: 'echo.proto', text: PROTO }];

    definition = (await writeGrpcDefinition(fixture.root, 'payments', { name: 'Echo', files })).id;
});

afterEach(async () => {
    server.stop();
    await fixture.stop();
});

function asked(url: string, definition?: string) {
    const grpc = { method: '', message: '', definition };

    const item = { ...createSendableItem({ kind: 'grpc', name: 'Echo' }), url, grpc };

    return inputOf(httpSendOf(item));
}

describe('reading the contract of a gRPC request', () => {
    it('reads the definition it names without reaching its server', async () => {
        const found = await readGrpcContract(contextOf(fixture), asked('', definition), SIGNAL);

        expect(found.ok && found.value.contract.services.map((service) => service.name)).toEqual([
            't.Echo',
        ]);
        expect(server.heard).toEqual([]);
    });

    it('asks the server without one, and says that it serves no reflection', async () => {
        await expect(
            readGrpcContract(contextOf(fixture), asked(server.url), SIGNAL),
        ).rejects.toMatchObject({ code: 'grpc-no-reflection' });
    });

    it('says why a request that cannot be resolved asks no server', async () => {
        const found = await readGrpcContract(contextOf(fixture), asked(''), SIGNAL);

        expect(found).toMatchObject({ ok: false, error: { code: 'request-no-url' } });
    });

    it('has nothing to read for a request of another kind', async () => {
        const found = await readGrpcContract(contextOf(fixture), inputOf({}), SIGNAL);

        expect(found).toMatchObject({ ok: false, error: { code: 'grpc-request-invalid' } });
    });
});
