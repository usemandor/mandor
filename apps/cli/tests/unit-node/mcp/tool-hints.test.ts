import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { TOOL_HINTS } from '../../../src/mcp/tool-hints.js';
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

/** What each tool does, as a client is told it before the call. */
const KIND_OF: Record<string, keyof typeof TOOL_HINTS> = {
    list_workspaces: 'read',
    list_items: 'read',
    get_item: 'read',
    list_environments: 'read',
    list_connections: 'read',
    list_docs: 'read',
    get_doc: 'read',
    list_models: 'read',
    get_model: 'read',
    get_response: 'read',
    create_collection: 'write',
    create_folder: 'write',
    create_request: 'write',
    update_request: 'write',
    create_graphql_request: 'write',
    update_graphql_request: 'write',
    create_grpc_request: 'write',
    update_grpc_request: 'write',
    list_grpc_definitions: 'read',
    save_grpc_definition: 'write',
    delete_grpc_definition: 'remove',
    create_message: 'write',
    update_message: 'write',
    create_socketio_message: 'write',
    update_socketio_message: 'write',
    create_mqtt_message: 'write',
    update_mqtt_message: 'write',
    create_stomp_message: 'write',
    create_grpc_message: 'write',
    update_stomp_message: 'write',
    update_grpc_message: 'write',
    create_graphql_operation: 'write',
    update_graphql_operation: 'write',
    create_connection: 'write',
    update_connection: 'write',
    delete_items: 'remove',
    delete_folder: 'remove',
    save_example: 'write',
    save_response: 'write',
    delete_response: 'remove',
    delete_example: 'remove',
    get_folder: 'read',
    update_folder: 'write',
    create_workspace: 'write',
    update_workspace: 'write',
    delete_workspace: 'remove',
    create_environment: 'write',
    update_environment: 'write',
    delete_environment: 'remove',
    create_doc: 'write',
    update_doc: 'write',
    delete_doc: 'remove',
    create_models: 'write',
    update_model: 'write',
    delete_model: 'remove',
    move_node: 'write',
    get_globals: 'read',
    update_globals: 'write',
    list_graphql_schemas: 'read',
    save_graphql_schema: 'write',
    delete_graphql_schema: 'remove',
    import_document: 'import',
    list_origins: 'read',
    list_changes: 'read',
    get_change: 'read',
    restore_change: 'remove',
    empty_origin: 'remove',
    remove_origin: 'remove',
    add_origin: 'connect',
    export_document: 'export',
    send_request: 'send',
    run_collection: 'send',
    test_connection: 'send',
};

describe('what a tool tells a client before it is called', () => {
    it('is the hints of its kind, for every tool the server lists', async () => {
        session = await startMcpSession(fixture.appData, { allow: { execute: true } });

        const { tools } = await session.client.listTools();

        expect(tools.map(({ name }) => name).toSorted()).toEqual(Object.keys(KIND_OF).toSorted());

        for (const [name, kind] of Object.entries(KIND_OF)) {
            expect(tools.find((tool) => tool.name === name)?.annotations, name).toEqual(
                TOOL_HINTS[kind],
            );
        }
    });
});
