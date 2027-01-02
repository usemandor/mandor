import { GRPC_REQUEST_ITEM_KIND } from '@mandor/schema';
import { writeGrpcDefinition, writeItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type EchoServer, PROTO, startEchoServer } from '../grpc/support/grpc-server.js';
import { startRunFixture, WORKSPACE, type RunFixture } from './support/run-fixture.js';

let fixture: RunFixture;
let echo: EchoServer;

beforeEach(async () => {
    echo = await startEchoServer();
    fixture = await startRunFixture();

    const files = [{ path: 'echo.proto', text: PROTO }];
    const root = fixture.server.root;
    const { id } = await writeGrpcDefinition(root, WORKSPACE, { name: 'Echo', files });
    const grpc = { method: 't.Echo/Unary', message: '{ "text": "hi" }', definition: id };

    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [call]\n');
    await writeItem(root, WORKSPACE, 'orders/call', {
        kind: GRPC_REQUEST_ITEM_KIND,
        name: 'Call',
        tags: [],
        body: { url: echo.url, grpc },
    });
});

afterEach(async () => {
    echo.stop();
    await fixture.stop();
});

describe('a gRPC request of a run', () => {
    it('is sent with the rest and told with its status, with no operation to name', async () => {
        const run = await fixture.run({ path: 'orders' });
        const step = run.ok ? run.value.steps[0] : undefined;

        expect(step).toMatchObject({ status: 0, error: null, passed: true });
        expect(step).not.toHaveProperty('operationName');
        expect(echo.heard.map(({ message }) => message.text)).toEqual(['hi']);
    });
});
