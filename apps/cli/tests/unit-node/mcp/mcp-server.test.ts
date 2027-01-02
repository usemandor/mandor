import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { McpAllow } from '../../../src/mcp/mcp-options.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

let fixture: CliFixture;
let session: McpSession | undefined;

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(async () => {
    await session?.close();
    session = undefined;
    await fixture.stop();
});

async function served(allow: Partial<McpAllow> = {}): Promise<McpSession> {
    session = await startMcpSession(fixture.appData, { allow });

    return session;
}

const READS = [
    'list_workspaces',
    'list_items',
    'get_item',
    'list_environments',
    'list_connections',
    'list_docs',
    'get_doc',
    'list_models',
    'get_model',
    'get_response',
    'list_origins',
    'get_folder',
    'get_globals',
    'list_graphql_schemas',
    'list_grpc_definitions',
    'list_changes',
    'get_change',
];

/** Reaches the host it is handed to bring work down. */
const CONNECTS = ['add_origin'];

const DELETES = [
    'delete_items',
    'delete_folder',
    'delete_example',
    'import_document',
    'export_document',
    'delete_workspace',
    'delete_environment',
    'delete_doc',
    'delete_model',
    'delete_response',
    'delete_graphql_schema',
    'delete_grpc_definition',
    'restore_change',
    'empty_origin',
    'remove_origin',
];

const WRITES = [
    'create_collection',
    'create_folder',
    'create_request',
    'update_request',
    'create_graphql_request',
    'update_graphql_request',
    'create_grpc_request',
    'update_grpc_request',
    'create_message',
    'update_message',
    'create_socketio_message',
    'update_socketio_message',
    'create_mqtt_message',
    'update_mqtt_message',
    'create_stomp_message',
    'create_grpc_message',
    'update_stomp_message',
    'update_grpc_message',
    'create_graphql_operation',
    'update_graphql_operation',
    'create_connection',
    'update_connection',
    'add_origin',
    'save_example',
    'save_response',
    'update_folder',
    'create_workspace',
    'update_workspace',
    'create_environment',
    'update_environment',
    'create_doc',
    'update_doc',
    'create_models',
    'update_model',
    'move_node',
    'update_globals',
    'save_graphql_schema',
    'save_grpc_definition',
];

const SENDS = ['send_request', 'run_collection', 'test_connection'];

async function toolNames(allow: Partial<McpAllow> = {}): Promise<string[]> {
    const { tools } = await (await served(allow)).client.listTools();

    return tools.map(({ name }) => name).toSorted();
}

/** Whether a JSON Schema, or one inside it, takes a list and does not say what is in it. */
function hasBareList(schema: unknown): boolean {
    if (typeof schema !== 'object' || schema === null) {
        return false;
    }

    const takesList = 'type' in schema && [schema.type].flat().includes('array');

    if (takesList && !('items' in schema) && !('prefixItems' in schema)) {
        return true;
    }

    return Object.values(schema).some(hasBareList);
}

describe('the tools the server of mandor mcp offers an agent', () => {
    it('lists the ones that read, write, delete and import, and none that sends', async () => {
        expect(await toolNames()).toEqual([...READS, ...DELETES, ...WRITES].toSorted());
    });

    /** A tool the person did not allow is not there to call: the agent cannot even try it. */
    it('lists the ones that send only with --allow-execute', async () => {
        expect(await toolNames({ execute: true })).toEqual(
            [...READS, ...DELETES, ...WRITES, ...SENDS].toSorted(),
        );
    });

    it('calls a tool that sends, when not allowed, a tool that does not exist', async () => {
        const call = (await served()).call('send_request', { id: 'payments/orders/list' });

        await expect(call).rejects.toThrow('Tool send_request not found');
        expect(fixture.received).toEqual([]);
    });

    /** A client asks before a call that may destroy, and never before one that only reads. */
    it('marks what reads as read only, what takes away or sends as destructive, and what sends as reaching out', async () => {
        const { tools } = await (await served({ execute: true })).client.listTools();

        for (const { name, annotations } of tools) {
            const destroys = DELETES.includes(name) || SENDS.includes(name);

            expect(annotations?.readOnlyHint, name).toBe(READS.includes(name));
            expect(annotations?.destructiveHint === true, name).toBe(destroys);
            expect(annotations?.openWorldHint, name).toBe(
                SENDS.includes(name) || CONNECTS.includes(name),
            );
        }
    });

    it('tells the agent, once, to read before it writes and to hand back the hash', async () => {
        const instructions = (await served()).client.getInstructions() ?? '';

        expect(instructions).toContain('Read before you write');
        expect(instructions).toContain('expectedHash');
        expect(instructions).not.toContain('send_request');
    });

    it.each([
        [{ execute: true }, 'Scripts do not run'],
        [{ execute: true, scripts: true }, 'Scripts run as they do in the app'],
    ])('tells the agent how to test and what scripts do, with %o', async (allow, scripts) => {
        const instructions = (await served(allow)).client.getInstructions() ?? '';

        expect(instructions).toContain('send_request');
        expect(instructions).toContain(scripts);
    });

    /** The agent cannot pass a flag: a tool that names one sends it after something it cannot do. */
    it('speaks to the agent in its tools, never in the flags of the command line', async () => {
        const { tools } = await (await served({ execute: true })).client.listTools();
        const flag = /--[a-z]|mandor [a-z]/u;

        for (const { name, description, inputSchema } of tools) {
            expect(`${String(description)} ${JSON.stringify(inputSchema)}`, name).not.toMatch(flag);
        }
    });

    /** Claude Code cuts what runs past 2048 characters, 4096 since 2.1.296: the end is not read. */
    it('says all it has to say within what an agent reads of it', async () => {
        const { client } = await served({ execute: true, scripts: true, secretsEnv: true });
        const { tools } = await client.listTools();
        const long = tools.filter(({ description = '' }) => description.length > 2048);

        expect(long.map(({ name }) => name)).toEqual([]);
        expect(client.getInstructions()?.length).toBeLessThanOrEqual(4096);
    });

    it('describes every tool and the input it takes', async () => {
        const { tools } = await (await served({ execute: true })).client.listTools();

        for (const { name, description, inputSchema } of tools) {
            expect(description?.length ?? 0, name).toBeGreaterThan(20);
            expect(inputSchema.type, name).toBe('object');
        }
    });

    /** Without it some clients refuse the tool, and with it every tool of the server. */
    it('says of every list it takes that it holds something', async () => {
        const { tools } = await (await served({ execute: true })).client.listTools();
        const bare = tools.filter(({ inputSchema }) => hasBareList(inputSchema));

        expect(bare.map(({ name }) => name)).toEqual([]);
        expect(hasBareList({ properties: { a: { type: ['string', 'array'] } } })).toBe(true);
    });
});
