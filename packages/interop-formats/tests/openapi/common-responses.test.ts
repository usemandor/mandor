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

    // Two names that collide in a level are numbered by their code, so that the order a document
    // writes its codes in says nothing of which keeps the bare one.
    it('are named the same whatever the order of the codes under an operation', async () => {
        const examples = (says: string) => ({
            description: says,
            content: { 'application/json': { examples: { one: { value: { says } } } } },
        });
        const failures = { Failure: examples('failed'), Client: examples('client') };
        const writing = async (responses: Record<string, unknown>) => {
            const document = {
                openapi: '3.1.0',
                info: { title: 'Shop', version: '1' },
                paths: { '/one': { get: { responses } }, '/two': { get: { responses } } },
                components: { responses: failures },
            };
            const level = (await imported(document)).collections[0]?.settings.responses ?? [];

            return level.map(({ name, status }) => `${status} ${name}`);
        };

        const forth = await writing({ default: shared('Failure'), '4XX': shared('Client') });
        const back = await writing({ '4XX': shared('Client'), default: shared('Failure') });

        expect(back).toEqual(forth);
    });

    // Reading a request numbers two examples of one name apart; what leaves once for all of them
    // must not take that number with it.
    it('keep their names beside an example of the same name that one request has', async () => {
        const named = (says: string, ...names: string[]) => ({
            description: says,
            content: {
                'application/json': {
                    examples: Object.fromEntries(names.map((name) => [name, { value: { name } }])),
                },
            },
        });
        const failing = shared('Failure');
        const document = await exported(
            await imported({
                openapi: '3.1.0',
                info: { title: 'Shop', version: '1' },
                paths: {
                    '/one': { get: { responses: { 200: named('fine', 'one'), default: failing } } },
                    '/two': { get: { responses: { default: failing } } },
                },
                components: { responses: { Failure: named('failed', 'zero', 'one') } },
            }),
        );
        const components = document['components'] as { responses: Record<string, unknown> };
        const examplesOf = (response: unknown) =>
            Object.keys(
                (response as { content: Record<string, { examples?: object }> }).content[
                    'application/json'
                ]?.examples ?? {},
            );

        expect(Object.values(components.responses).map(examplesOf)).toEqual([['default', 'one']]);
    });

    // What leaves writes every operation that takes a level's response as calling it, so counting
    // only who called it here would share more on the next import than on this one.
    it('count an operation that writes out what a component says as one of those that answer it', async () => {
        const failing = answer('failed');
        const data = await imported({
            openapi: '3.1.0',
            info: { title: 'Shop', version: '1' },
            paths: {
                '/one': { get: { responses: { default: shared('Failure') } } },
                '/two': { get: { responses: { default: failing } } },
                '/three': { get: { responses: { default: shared('Same') } } },
                '/four': { get: { responses: { 200: { description: 'ok' } } } },
                '/five': { get: { responses: { 200: { description: 'ok' } } } },
            },
            components: { responses: { Failure: failing, Same: failing } },
        });

        expect(namesOf(data.collections[0])).toEqual(['Failure']);
    });

    // Else whoever opens the one request would read as inherited what only it says.
    it('are not made of what a single operation calls, alone in its folder or not', async () => {
        const data = await imported({
            openapi: '3.1.0',
            info: { title: 'Shop', version: '1' },
            paths: {
                '/one': { get: { tags: ['Alone'], responses: { 400: shared('Failure') } } },
                '/two': { get: { tags: ['Other'], responses: { 200: { description: 'ok' } } } },
            },
            components: { responses: { Failure: answer('failed') } },
        });

        expect(data.collections[0]?.settings.responses).toBeUndefined();
        expect(data.collections[0]?.folders.map(namesOf)).toEqual([[], []]);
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
