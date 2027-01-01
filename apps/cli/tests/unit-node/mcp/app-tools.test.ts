import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { startMcpSession } from '../support/mcp-session.js';
import { testIo } from '../support/test-io.js';

/** The tools that only a workspace of Realtime can take. */
const REALTIME = [
    'create_connection',
    'create_graphql_operation',
    'create_message',
    'create_mqtt_message',
    'create_socketio_message',
    'create_stomp_message',
    'list_connections',
    'test_connection',
    'update_connection',
    'update_graphql_operation',
    'update_message',
    'update_mqtt_message',
    'update_socketio_message',
    'update_stomp_message',
];

/** The tools that only a workspace of Request can take. */
const REQUEST = [
    'create_graphql_request',
    'create_grpc_request',
    'delete_grpc_definition',
    'list_grpc_definitions',
    'save_grpc_definition',
    'create_request',
    'delete_example',
    'delete_response',
    'get_response',
    'run_collection',
    'save_example',
    'save_response',
    'send_request',
    'update_graphql_request',
    'update_grpc_request',
    'update_request',
];

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(async () => {
    await fixture.stop();
});

async function offered(app: 'request' | 'realtime' | null) {
    const session = await startMcpSession(fixture.appData, { app, allow: { execute: true } });
    const { tools } = await session.client.listTools();
    const instructions = session.client.getInstructions() ?? '';

    await session.close();

    return { names: tools.map(({ name }) => name), instructions };
}

describe('a server started for one app', () => {
    it.each([
        ['request', REALTIME, 'test_connection'],
        ['realtime', REQUEST, 'send_request'],
    ] as const)('offers %s every tool but the ones of the other app', async (app, other, named) => {
        const [every, own] = await Promise.all([offered(null), offered(app)]);

        expect(own.names).toEqual(every.names.filter((name) => !other.includes(name)));
        expect(every.names).toEqual(expect.arrayContaining([...other]));
        expect(own.instructions).not.toContain(named);
    });

    it('narrows what mandor tool lists the same way', async () => {
        const ran = testIo(['tool', '--app', 'request', '--json'], { appData: fixture.appData });

        await expect(runMandor(ran.io)).resolves.toBe(0);
        expect(ran.out.text()).toContain('"create_request"');
        expect(ran.out.text()).not.toContain('"create_message"');
    });

    it('takes no other name for an app', async () => {
        const ran = testIo(['mcp', '--app', 'sync'], { appData: fixture.appData });

        await expect(runMandor(ran.io)).resolves.toBe(2);
        expect(ran.err.text()).toContain('--app takes request or realtime, not "sync".');
    });
});
