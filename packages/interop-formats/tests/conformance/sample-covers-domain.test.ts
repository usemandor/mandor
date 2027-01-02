import type { WorkspaceData, WorkspaceFolderNode } from '@mandor/interop-core';
import {
    type CollectionItem,
    graphqlRequestItemSchema,
    grpcMessageItemSchema,
    grpcRequestItemSchema,
    messageItemSchema,
    mqttMessageItemSchema,
    operationItemSchema,
    requestItemSchema,
    socketIoMessageItemSchema,
    stompMessageItemSchema,
    type WorkspaceKind,
    workspaceBundleSchema,
} from '@mandor/schema';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { documentsOf } from '../../src/mandor/export/documents-of.js';
import { FULL_ASYNC_WORKSPACE } from './full-async-workspace.js';
import { FULL_SYNC_WORKSPACE } from './full-sync-workspace.js';
import { type SchemaTarget, uncoveredLeaves } from './support/schema-leaves.js';

/** The tables of a request whose rows have the shape of a query row. */
const ROWS = [
    'headers[]',
    'pathParams[]',
    'body<type=form>.fields[]',
    'body<type=urlencoded>.fields[]',
];

/** The user properties of MQTT, which are rows too and are no query. */
const MQTT_ROWS = [
    'bundle.connections[].mqtt.userProperties[]',
    'mqtt.properties.userProperties[]',
];
/** The headers of STOMP, which are rows too and are no query. */
const STOMP_ROWS = [
    'bundle.connections[].stomp.connectHeaders[]',
    'bundle.connections[].subscriptions[].stomp.headers[]',
    'stomp.headers[]',
];

/**
 * How a list of the query repeats its name is a mark of a row of any table, as every row has one
 * shape; only a query row means something with it, and the sample holds it there.
 */
const EXPLODE_ELSEWHERE = [
    ...ROWS.flatMap((rows) => [`request.${rows}`, `request.examples[].request.${rows}`]),
    'request.examples[].request.query[]',
    'graphql.query[]',
    ...['graphql', 'graphql.examples[].request', 'grpc'].flatMap((holder) => [
        `${holder}.headers[]`,
        `${holder}.pathParams[]`,
    ]),
    'graphql.examples[].request.query[]',
    'bundle.collections[].headers[]',
    'bundle.connections[].headers[]',
    'bundle.connections[].params[]',
    ...MQTT_ROWS,
    ...STOMP_ROWS,
].map((rows) => `${rows}.explode`);

/**
 * A pair written with no `=` is a mark of a query row, and of nothing else a row is in: the sample
 * holds it in every query and in the params of a connection.
 */
const BARE_ELSEWHERE = [
    ...ROWS.flatMap((rows) => [`request.${rows}`, `request.examples[].request.${rows}`]),
    ...['graphql', 'graphql.examples[].request', 'grpc'].flatMap((holder) => [
        `${holder}.headers[]`,
        `${holder}.pathParams[]`,
    ]),
    'bundle.collections[].headers[]',
    'bundle.connections[].headers[]',
    ...MQTT_ROWS,
    ...STOMP_ROWS,
].map((rows) => `${rows}.bare`);

/**
 * What no sample can hold, and why. A path starts at the name of its schema: `bundle` is what a
 * workspace leaves as, the others the body of an item of that kind.
 */
const EXEMPT_EVERYWHERE = [
    ...EXPLODE_ELSEWHERE,
    ...BARE_ELSEWHERE,
    // The app a bundle names is the one it was made in: a sample is of one app.
    'bundle.app',
    // Shared responses round trip with all they say in `mandor/shared-responses.test.ts`: the
    // samples go through every format, and only two keep them apart from the requests.
    'bundle.responses',
    // The variables a workspace had of its own before environments: read and moved, never written.
    'bundle.workspace.variables',
    // The claim of the import that wrote an environment: not the user's, the file never carries it.
    'bundle.environments[].origin',
];

type AppSample = {
    app: WorkspaceKind;
    data: WorkspaceData;
    /** The schema of the body of each kind of item the app has. */
    itemSchemas: Readonly<Record<string, z.ZodType>>;
    exempt: readonly string[];
};

const SAMPLES: readonly AppSample[] = [
    {
        app: 'sync',
        data: FULL_SYNC_WORKSPACE,
        itemSchemas: {
            request: requestItemSchema,
            graphql: graphqlRequestItemSchema,
            grpc: grpcRequestItemSchema,
        },
        exempt: [
            ...EXEMPT_EVERYWHERE,
            // Request has no connections.
            'bundle.connections',
            // The way files kept the schema of a response before the example owned it: read, never written.
            'request.responseSchemas',
            'graphql.responseSchemas',
            // A call has no query, no path rows and no schema of its answers to write: its message
            // and its metadata say all it sends.
            'grpc.query',
            'grpc.pathParams',
            'grpc.responseSchemas',
            'grpc.examples[].request.query',
            'grpc.examples[].request.pathParams',
            'grpc.examples[].request.headers',
            // A response header written as a `[name, value]` pair: read, never written.
            'request.examples[].headers[]<array>',
            'grpc.examples[].headers[]<array>',
            // The call to a shared response, which the workspace keeps apart from its items.
            'request.examples[].$ref',
            'graphql.examples[].$ref',
            'grpc.examples[].$ref',
            // A gRPC example answers a call: its changes have no field for another kind's body.
            'grpc.examples[].request.body',
            'grpc.examples[].request.graphql',
            // A call reads no setting of HTTP: the other two kinds take every variant of them.
            'grpc.settings',
            'grpc.examples[].request.settings',
            // An example answers in the shape of its item: a form body on an HTTP request, a
            // GraphQL query on a GraphQL one. The schema of the example is one for both, but the
            // other kind's field is no state an item can be in.
            'request.examples[].request.graphql',
            'graphql.examples[].request.body',
            'request.examples[].request.grpc',
            'graphql.examples[].request.grpc',
            // The empty `file` of a binary body says that none is written: it is no data.
            'request.body<type=binary>.file<string>',
        ],
    },
    {
        app: 'async',
        data: FULL_ASYNC_WORKSPACE,
        itemSchemas: {
            message: messageItemSchema,
            socketio: socketIoMessageItemSchema,
            stomp: stompMessageItemSchema,
            'grpc-message': grpcMessageItemSchema,
            operation: operationItemSchema,
            mqtt: mqttMessageItemSchema,
        },
        exempt: [
            ...EXEMPT_EVERYWHERE,
            // The claim of the import that wrote a connection: the bundle never carries it.
            'bundle.connections[].origin',
            // Realtime keeps no auth and no headers on a collection or a folder (`folderSettings`
            // of its formats), so no workspace of it holds them.
            'bundle.collections[].auth',
            'bundle.collections[].headers',
        ],
    },
];

function itemsOf(level: WorkspaceFolderNode): CollectionItem[] {
    return [...level.items, ...level.folders.flatMap(itemsOf)];
}

function allItems(data: WorkspaceData): CollectionItem[] {
    return data.collections.flatMap(itemsOf);
}

/** The body of each item of a kind as its schema reads it: flat, the name of the item among its keys. */
function bodiesOf(items: readonly CollectionItem[], kind: string): Record<string, unknown>[] {
    return items
        .filter((item) => item.kind === kind)
        .map((item) => ({ name: item.name, ...item.body }));
}

function jsonSchemaOf(schema: z.ZodType): unknown {
    return z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
}

function targetsOf({ app, data, itemSchemas }: AppSample): SchemaTarget[] {
    const [file] = documentsOf(data, app);
    const items = allItems(data);

    return [
        {
            name: 'bundle',
            schema: jsonSchemaOf(workspaceBundleSchema),
            instances: [file?.document],
        },
        ...Object.entries(itemSchemas).map(([kind, schema]) => ({
            name: kind,
            schema: jsonSchemaOf(schema),
            instances: bodiesOf(items, kind),
        })),
    ];
}

describe.each(SAMPLES)('the full sample of $app', (sample) => {
    it('is a valid workspace: its bundle and the body of each item read as the domain reads them', () => {
        const [file] = documentsOf(sample.data, sample.app);
        const items = allItems(sample.data);

        expect(workspaceBundleSchema.safeParse(file?.document).success).toBe(true);

        for (const [kind, schema] of Object.entries(sample.itemSchemas)) {
            for (const body of bodiesOf(items, kind)) {
                expect(schema.safeParse(body).error?.issues ?? []).toEqual([]);
            }
        }
    });

    it('holds no item of a kind that no schema of the app reads', () => {
        const kinds = new Set(allItems(sample.data).map((item) => item.kind));

        expect([...kinds].sort()).toEqual(Object.keys(sample.itemSchemas).sort());
    });

    it('uses every field of the domain and takes every variant of it at least once', () => {
        expect(uncoveredLeaves(targetsOf(sample), sample.exempt)).toEqual([]);
    });
});

describe('the guard that walks the schemas', () => {
    const MINI = z.object({
        name: z.string(),
        mode: z.enum(['a', 'b']),
        auth: z.discriminatedUnion('type', [
            z.object({ type: z.literal('x'), value: z.string() }),
            z.object({ type: z.literal('y') }),
        ]),
        tags: z.array(z.string()),
        level: z.number().default(3),
        child: z.object({ note: z.string() }).optional(),
    });

    function problemsOf(instance: unknown, exempt: readonly string[] = []): string[] {
        return uncoveredLeaves(
            [{ name: 'mini', schema: jsonSchemaOf(MINI), instances: [instance] }],
            exempt,
        );
    }

    const TAKEN = { name: 'n', mode: 'a', auth: { type: 'x', value: 'v' }, tags: [], level: 3 };

    it('names what an instance leaves out: a path, a default left alone, a variant, an enum member', () => {
        expect(problemsOf(TAKEN)).toEqual([
            'mini.auth<type=y>: never appears',
            'mini.child: never appears',
            'mini.level: only its default or empty values appear',
            'mini.mode: b never appears',
            'mini.tags[]: never appears',
        ]);
    });

    it('is satisfied by an instance that takes all of it, and by two that take it between them', () => {
        const whole = {
            name: 'n',
            mode: 'a',
            auth: { type: 'x', value: 'v' },
            tags: ['t'],
            level: 4,
        };
        const other = { ...whole, mode: 'b', auth: { type: 'y' }, child: { note: 'z' } };
        const targets = [{ name: 'mini', schema: jsonSchemaOf(MINI), instances: [whole, other] }];

        expect(uncoveredLeaves(targets)).toEqual([]);
    });

    it('leaves out the paths it is told to and what hangs from them', () => {
        expect(problemsOf(TAKEN, ['mini.auth', 'mini.child', 'mini.tags'])).toEqual([
            'mini.level: only its default or empty values appear',
            'mini.mode: b never appears',
        ]);
    });
});
