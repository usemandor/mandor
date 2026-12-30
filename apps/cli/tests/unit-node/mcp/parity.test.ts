import { CLAIMED_BODY_KEYS } from '@mandor/interop-core';
import {
    collectionItemEnvelopeSchema,
    connectionFieldsSchema,
    environmentSchema,
    folderSettingsSchema,
    graphqlRequestItemSchema,
    messageItemSchema,
    operationItemSchema,
    requestExampleSchema,
    requestItemSchema,
    requestSettingsFieldsSchema,
    savedGraphqlSchemaSchema,
    socketIoMessageItemSchema,
    variableSchema,
    workspaceSchema,
} from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

/**
 * Everything a file of the workspace keeps, against the tools that write it. A field a schema
 * gains has to get a field in a tool, or a reason here for why no agent writes it.
 */
type Parity = {
    what: string;
    keys: string[];
    /** The tools that write it between all of them. */
    tools: string[];
    /** A key of the file that the tool says by another name. */
    renamed?: Record<string, string>;
    /** A key no tool writes, with the reason. */
    exceptions?: Record<string, string>;
};

const DRAWN = 'drawn when it is made, and it names the file';
const IMPORTED = 'written by an import, never by hand';
const BY_EXAMPLES = 'each example is written by name';

const REQUEST_WRITTEN = {
    examples: BY_EXAMPLES,
    responseSchemas: 'of old files, read into the schema of each example',
};

const EXAMPLE = requestExampleSchema.shape;

/**
 * What the export reads of a message, which is more than its schema names: a key an import wrote
 * and the export reads is one an agent has to be able to write too.
 */
const EXPORTED_MESSAGE = {
    kind: 'the tool that makes it says it',
    origin: IMPORTED,
    security: IMPORTED,
    messageName: IMPORTED,
};

const PARITY: Parity[] = [
    {
        what: 'a workspace',
        keys: Object.keys(workspaceSchema.shape),
        tools: ['create_workspace', 'update_workspace'],
        exceptions: { id: DRAWN, kind: 'the app chosen when it is made', importOrigin: IMPORTED },
    },
    {
        what: 'a collection or folder',
        keys: Object.keys(folderSettingsSchema.shape),
        tools: ['update_folder'],
        exceptions: {
            order: 'move_node sets it',
            importOrigin: IMPORTED,
        },
    },
    {
        what: 'the envelope of an item',
        keys: Object.keys(collectionItemEnvelopeSchema.shape),
        tools: ['create_request', 'update_request'],
        exceptions: { kind: 'the tool that makes it says it', origin: IMPORTED },
    },
    {
        what: 'a request of HTTP',
        keys: Object.keys(requestItemSchema.in.shape),
        tools: ['create_request', 'update_request'],
        exceptions: REQUEST_WRITTEN,
    },
    {
        what: 'a GraphQL request',
        keys: Object.keys(graphqlRequestItemSchema.in.shape),
        tools: ['create_graphql_request', 'update_graphql_request'],
        exceptions: REQUEST_WRITTEN,
    },
    {
        what: 'the settings of a request',
        keys: Object.keys(requestSettingsFieldsSchema.shape),
        tools: ['settings'],
    },
    {
        what: 'an example',
        keys: Object.keys(EXAMPLE),
        tools: ['save_example'],
        exceptions: { $ref: 'a shared response is its own file, which an example only names' },
    },
    {
        what: 'what an example sends otherwise',
        keys: Object.keys(EXAMPLE.request.unwrap().shape),
        tools: ['overrides'],
    },
    {
        what: 'a WebSocket message',
        keys: Object.keys(messageItemSchema.shape),
        tools: ['create_message', 'update_message'],
    },
    {
        what: 'a Socket.IO message',
        keys: Object.keys(socketIoMessageItemSchema.shape),
        tools: ['create_socketio_message', 'update_socketio_message'],
    },
    {
        what: 'a WebSocket message the export reads',
        keys: [...CLAIMED_BODY_KEYS],
        tools: ['create_message', 'update_message'],
        exceptions: { ...EXPORTED_MESSAGE, event: 'of Socket.IO', expectAck: 'of Socket.IO' },
    },
    {
        what: 'a Socket.IO message the export reads',
        keys: [...CLAIMED_BODY_KEYS],
        tools: ['create_socketio_message', 'update_socketio_message'],
        exceptions: { ...EXPORTED_MESSAGE, channel: 'of WebSocket' },
    },
    {
        what: 'a GraphQL operation',
        keys: Object.keys(operationItemSchema.shape),
        tools: ['create_graphql_operation', 'update_graphql_operation'],
    },
    {
        what: 'a connection',
        keys: Object.keys(connectionFieldsSchema.shape),
        tools: ['create_connection', 'update_connection'],
        renamed: { environmentId: 'environment' },
        exceptions: { id: DRAWN, origin: IMPORTED },
    },
    {
        what: 'a saved GraphQL schema',
        keys: Object.keys(savedGraphqlSchemaSchema.shape),
        tools: ['save_graphql_schema'],
    },
    {
        what: 'an environment',
        keys: Object.keys(environmentSchema.shape),
        tools: ['create_environment', 'update_environment'],
        exceptions: { id: DRAWN, origin: IMPORTED },
    },
    {
        what: 'a variable',
        keys: Object.keys(variableSchema.shape),
        tools: ['variable'],
    },
];

type Schema = { properties?: Record<string, Schema>; items?: Schema; anyOf?: Schema[] };

/** The properties of an object of a tool schema, through a list of them or a nullable one. */
function propertiesOf(schema: Schema | undefined): Record<string, Schema> {
    if (schema === undefined) {
        return {};
    }

    const inner = [schema.items, ...(schema.anyOf ?? [])].map(propertiesOf);

    return Object.assign({}, ...inner, schema.properties) as Record<string, Schema>;
}

/** The fields each tool takes, plus the objects inside them that have a schema of their own. */
async function surface(session: McpSession): Promise<Map<string, string[]>> {
    const { tools } = await session.client.listTools();
    const inputs = new Map(
        tools.map(({ name, inputSchema }) => [name, propertiesOf(inputSchema as Schema)]),
    );
    const inside = {
        settings: inputs.get('update_request')?.['settings'],
        overrides: inputs.get('save_example')?.['request'],
        variable: inputs.get('update_environment')?.['set'],
    };
    const listed = new Map([...inputs].map(([name, fields]) => [name, Object.keys(fields)]));

    for (const [name, schema] of Object.entries(inside)) {
        listed.set(name, Object.keys(propertiesOf(schema)));
    }

    return listed;
}

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('everything a person edits has a tool', () => {
    it.each(PARITY)('writes every field of $what', async (parity) => {
        const { keys, tools, renamed = {}, exceptions = {} } = parity;
        const fields = await surface(session);
        const written = tools.flatMap((tool) => fields.get(tool) ?? []);
        const missing = keys.filter(
            (key) => !(key in exceptions) && !written.includes(renamed[key] ?? key),
        );

        expect(missing).toEqual([]);
        expect(Object.keys(exceptions).filter((key) => !keys.includes(key))).toEqual([]);
    });
});
