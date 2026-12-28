import type { WorkspaceData, WorkspaceFolderNode } from '@mandor/interop-core';
import { parseSendableItem, requestResponses } from '@mandor/schema';
import { beforeAll, describe, expect, it } from 'vitest';

import { openapiFormat } from '../../src/index.js';
import { componentResponsesOf } from '../../src/openapi/import/component-responses.js';
import { importedWith } from '../conformance/support/read-back.js';

function shared(name: string): { $ref: string } {
    return { $ref: `#/components/responses/${name}` };
}

function answer(says: string): Record<string, unknown> {
    return {
        description: says,
        content: { 'application/json': { schema: { type: 'object' }, example: { says } } },
    };
}

/** Each operation: its folder and what it declares. */
const OPERATIONS: Record<string, [string, Record<string, unknown>]> = {
    one: ['Orders', { 400: shared('BadRequest'), 404: shared('NotFound') }],
    two: ['Orders', { 400: shared('BadRequest'), 404: shared('NotFound') }],
    three: ['Orders', { 400: answer('its own'), default: shared('Failure') }],
    four: ['Users', { 400: shared('BadRequest'), 404: shared('NotFound') }],
    five: ['Users', { 400: shared('BadRequest') }],
};

const DOCUMENT = {
    openapi: '3.1.0',
    info: { title: 'Shop', version: '1' },
    paths: Object.fromEntries(
        Object.entries(OPERATIONS).map(([name, [tag, responses]]) => [
            `/${name}`,
            { get: { operationId: name, tags: [tag], responses } },
        ]),
    ),
    components: {
        responses: {
            BadRequest: answer('bad request'),
            NotFound: answer('not found'),
            Failure: answer('failed'),
        },
    },
};

/** What each request documents, by its name: what it has and what comes down to it. */
function documentedBy(data: WorkspaceData): Record<string, string[]> {
    const documented: Record<string, string[]> = {};

    function walk(level: WorkspaceFolderNode, above: readonly WorkspaceFolderNode[]): void {
        const levels = [level, ...above];

        for (const item of level.items) {
            const taken = requestResponses(levels, parseSendableItem(item));

            documented[item.name] = taken
                .map(({ example }) => `${example.status} ${example.body.replaceAll(/\s/gu, '')}`)
                .sort();
        }

        level.folders.forEach((folder) => {
            walk(folder, levels);
        });
    }

    data.collections.forEach((collection) => {
        walk(collection, []);
    });

    return documented;
}

function namesOf(level: WorkspaceFolderNode | undefined): string[] {
    return (level?.settings.responses ?? []).map(({ name }) => name);
}

async function imported(document: unknown): Promise<WorkspaceData> {
    const files = [{ path: 'api.json', text: JSON.stringify(document) }];

    return (await importedWith(openapiFormat, 'sync', files)).data;
}

async function exported(data: WorkspaceData): Promise<Record<string, unknown>> {
    const codec = await openapiFormat.load();
    const [file] = codec.documentsOf(data);

    return file?.document as Record<string, unknown>;
}

function says(status: string, says: string): string {
    return `${status} {"says":"${says}"}`;
}

const EXPECTED = {
    one: [says('400', 'badrequest'), says('404', 'notfound')],
    two: [says('400', 'badrequest'), says('404', 'notfound')],
    three: [says('', 'failed'), says('400', 'itsown')],
    four: [says('400', 'badrequest'), says('404', 'notfound')],
    five: [says('400', 'badrequest')],
};

describe('the responses the operations of a document share', () => {
    let data: WorkspaceData;

    beforeAll(async () => {
        data = await imported(DOCUMENT);
    });

    it('are written once on the level where more than half of the operations name them', () => {
        const [collection] = data.collections;

        expect(namesOf(collection)).toEqual(['BadRequest', 'NotFound']);
        expect(collection?.folders.flatMap(namesOf)).toEqual([]);
    });

    it('leave each operation documenting what the document said of it', () => {
        expect(documentedBy(data)).toEqual(EXPECTED);
    });

    it('leave as components, named by the operations that take them', async () => {
        const document = await exported(data);
        const paths = document['paths'] as Record<
            string,
            { get: { responses: Record<string, unknown> } }
        >;

        expect(
            Object.keys((document['components'] as { responses: object }).responses).sort(),
        ).toEqual(['BadRequest', 'NotFound']);
        expect(paths['/one']?.get.responses['400']).toEqual(shared('BadRequest'));
        expect(Object.keys(paths['/five']?.get.responses ?? {})).toEqual(['400']);
        expect(paths['/three']?.get.responses['400']).not.toHaveProperty('$ref');
    });

    it('come back the same from the document that was written', async () => {
        const again = await imported(await exported(data));
        const [collection] = again.collections;

        expect(namesOf(collection)).toEqual(['BadRequest', 'NotFound']);
        expect(documentedBy(again)).toEqual(EXPECTED);
    });

    it('keep a name each when two levels give one name to two answers', async () => {
        const levelled = (says: string): WorkspaceFolderNode => ({
            name: says,
            settings: {
                variables: [],
                headers: [],
                responses: [
                    {
                        name: 'Failure',
                        status: '500',
                        contentType: 'application/json',
                        body: `{"says":"${says}"}`,
                    },
                ],
            },
            folders: [],
            items: [
                {
                    kind: 'request',
                    name: says,
                    tags: [],
                    body: { method: 'GET', url: `/${says}` },
                },
            ],
        });
        const document = await exported({
            ...data,
            collections: data.collections.map((collection) => ({
                ...collection,
                settings: { variables: [], headers: [] },
                folders: [levelled('a'), levelled('b')],
                items: [],
            })),
        });
        const { responses } = document['components'] as { responses: object };

        expect(Object.keys(responses)).toEqual(['Failure', 'Failure2']);
    });

    it('are read off a Swagger 2 document too', async () => {
        const reference = { $ref: '#/responses/BadRequest' };
        const swagger = await imported({
            swagger: '2.0',
            info: { title: 'Shop', version: '1' },
            produces: ['application/json'],
            paths: {
                '/one': { get: { responses: { 400: reference } } },
                '/two': { get: { responses: { 400: reference } } },
            },
            responses: { BadRequest: { description: 'bad', schema: { type: 'object' } } },
        });

        expect(namesOf(swagger.collections[0])).toEqual(['BadRequest']);
    });

    it('know the component of a response by its reference, escapes and default included', () => {
        const written = {
            responses: { 400: shared('a~1b~0c'), default: shared('Failure'), 200: {} },
        };

        expect(componentResponsesOf(written)).toEqual({ 400: 'a/b~c', '': 'Failure' });
        expect(componentResponsesOf({ responses: { 200: {} } })).toBeUndefined();
    });
});
