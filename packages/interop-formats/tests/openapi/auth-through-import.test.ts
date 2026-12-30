import {
    documentYamlOf,
    type ImportResource,
    type InteropScope,
    workspaceDataInScope,
    type WorkspaceData,
} from '@mandor/interop-core';
import type { CollectionItem, ConcreteAuth } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { documentsOf } from '../../src/openapi/export/documents-of.js';
import { documentToInterop } from '../../src/openapi/import/document-to-interop.js';
import { importResourcesOf } from '../../src/openapi/import/import-resources.js';

const SCHEMES = {
    bearer: { type: 'http', scheme: 'bearer' },
    basic: { type: 'http', scheme: 'basic' },
    apiKey: { type: 'apiKey', name: 'X-Key', in: 'header' },
    implicit: {
        type: 'oauth2',
        flows: { implicit: { authorizationUrl: 'https://a.example/auth', scopes: {} } },
    },
};

type SchemeName = keyof typeof SCHEMES;

/** What one operation says: a scheme, an empty list, or nothing at all. */
type Said = SchemeName | 'open' | 'silent';

type Case = {
    title: string;
    root?: SchemeName;
    declared: SchemeName[];
    operations: Said[];
    /** The credential each operation asks for, as Mandor names it. */
    sent: string[];
    /** The same, imported as a collection into a workspace that sends basic. */
    elsewhere: string[];
};

const CASES: Case[] = [
    {
        title: 'bearer at the root',
        root: 'bearer',
        declared: ['bearer'],
        operations: ['silent', 'silent'],
        sent: ['bearer', 'bearer'],
        elsewhere: ['bearer', 'bearer'],
    },
    {
        title: 'bearer at the root and one operation with basic',
        root: 'bearer',
        declared: ['bearer', 'basic'],
        operations: ['silent', 'basic'],
        sent: ['bearer', 'basic'],
        elsewhere: ['bearer', 'basic'],
    },
    {
        title: 'two with bearer and one with nothing',
        declared: ['bearer'],
        operations: ['bearer', 'bearer', 'silent'],
        sent: ['bearer', 'bearer', 'none'],
        elsewhere: ['bearer', 'bearer', 'none'],
    },
    {
        title: 'two with bearer and one with an empty security',
        declared: ['bearer'],
        operations: ['bearer', 'bearer', 'open'],
        sent: ['bearer', 'bearer', 'none'],
        elsewhere: ['bearer', 'bearer', 'none'],
    },
    {
        title: 'two with bearer and one with basic',
        declared: ['bearer', 'basic'],
        operations: ['bearer', 'bearer', 'basic'],
        sent: ['bearer', 'bearer', 'basic'],
        elsewhere: ['bearer', 'bearer', 'basic'],
    },
    {
        title: 'two with an api key and one with bearer',
        declared: ['bearer', 'apiKey'],
        operations: ['apiKey', 'apiKey', 'bearer'],
        sent: ['apikey', 'apikey', 'bearer'],
        elsewhere: ['apikey', 'apikey', 'bearer'],
    },
    {
        title: 'two open and one with bearer',
        declared: ['bearer'],
        operations: ['silent', 'silent', 'bearer'],
        sent: ['none', 'none', 'bearer'],
        elsewhere: ['none', 'none', 'bearer'],
    },
    {
        title: 'a declared scheme nobody asks for',
        declared: ['bearer'],
        operations: ['silent', 'silent'],
        sent: ['none', 'none'],
        elsewhere: ['none', 'none'],
    },
    {
        title: 'implicit OAuth on most operations and an api key on two',
        declared: ['implicit', 'apiKey'],
        operations: ['implicit', 'implicit', 'implicit', 'apiKey', 'apiKey'],
        sent: ['none', 'none', 'none', 'apikey', 'apikey'],
        elsewhere: ['none', 'none', 'none', 'apikey', 'apikey'],
    },
    {
        title: 'no scheme at all',
        declared: [],
        operations: ['silent', 'silent'],
        sent: ['none', 'none'],
        elsewhere: ['basic', 'basic'],
    },
];

const ELSEWHERE: ConcreteAuth = { type: 'basic', username: 'ana', password: '' };

/** How an operation writes what it says; nothing for one that says nothing. */
function requirementOf(said: Said): unknown[] | undefined {
    if (said === 'silent') {
        return undefined;
    }

    return said === 'open' ? [] : [{ [said]: [] }];
}

function documentOf({ root, declared, operations }: Case, openapi: string) {
    const paths = operations.map((said, index) => {
        const security = requirementOf(said);
        const operation = {
            operationId: `op${String(index)}`,
            responses: { '200': { description: 'ok' } },
            ...(security === undefined ? {} : { security }),
        };

        return [`/op${String(index)}`, { get: operation }] as const;
    });
    const securitySchemes = Object.fromEntries(declared.map((name) => [name, SCHEMES[name]]));

    return {
        openapi,
        info: { title: 'Pets', version: '1.0.0' },
        servers: [{ url: 'https://api.example' }],
        ...(root === undefined ? {} : { security: [{ [root]: [] }] }),
        components: { securitySchemes },
        paths: Object.fromEntries(paths),
    };
}

async function imported(document: unknown, scope: InteropScope = 'workspace') {
    const ir = await documentToInterop(documentYamlOf(document));

    return importResourcesOf(ir, scope);
}

function itemsOf(resources: ImportResource[]): CollectionItem[] {
    return resources
        .filter((resource) => resource.itemKind === 'request')
        .map(({ name, fields }) => ({ kind: 'request', name, tags: [], body: fields }));
}

function workspaceAuthIn(resources: ImportResource[]): ConcreteAuth | undefined {
    const found = resources.find((resource) => resource.place === 'workspace');

    return (found?.fields as { auth: ConcreteAuth } | undefined)?.auth;
}

function authOfItem(item: CollectionItem): ConcreteAuth | undefined {
    const { auth } = item.body as { auth?: ConcreteAuth };

    return auth;
}

function sentBy(resources: ImportResource[], above = workspaceAuthIn(resources)): string[] {
    return itemsOf(resources).map((item) => (authOfItem(item) ?? above)?.type ?? 'none');
}

function workspaceOf(resources: ImportResource[]): WorkspaceData {
    return {
        name: 'Pets',
        auth: workspaceAuthIn(resources),
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: [
            {
                name: 'Pets',
                settings: { variables: [], headers: [] },
                folders: [],
                items: itemsOf(resources),
            },
        ],
    };
}

function exported(resources: ImportResource[], scope: InteropScope): unknown {
    const [file] = documentsOf(workspaceDataInScope(workspaceOf(resources), scope));

    return file?.document;
}

const VERSIONS = ['3.0.3', '3.1.0'];

const ROUND_TRIPS = CASES.flatMap((each) =>
    VERSIONS.flatMap((version) =>
        (['workspace', 'collection'] as const).map(
            (scope) => [each.title, version, scope, each] as const,
        ),
    ),
);

describe('the credential each operation asks for, through an import', () => {
    it.each(ROUND_TRIPS)(
        'survives the export and a second import: %s (%s, %s)',
        async (_title, version, scope, each) => {
            const first = await imported(documentOf(each, version));
            const again = await imported(exported(first, scope));

            expect(sentBy(first)).toEqual(each.sent);
            expect(sentBy(again)).toEqual(each.sent);
            expect(workspaceAuthIn(again)).toEqual(workspaceAuthIn(first));
            expect(itemsOf(again).map(authOfItem)).toEqual(itemsOf(first).map(authOfItem));
        },
    );

    it.each(CASES.map((each) => [each.title, each] as const))(
        'borrows nothing from the workspace it goes into: %s',
        async (_title, each) => {
            const resources = await imported(documentOf(each, '3.1.0'), 'collection');

            expect(sentBy(resources, ELSEWHERE)).toEqual(each.elsewhere);
        },
    );
});
