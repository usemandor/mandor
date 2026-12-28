import { createConnection, type PlainVariable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { WorkspaceData } from '../../src/workspace/workspace-data.js';
import { workspaceWithValues, type WriterAt } from '../../src/workspace/workspace-with-values.js';

function variable(name: string): PlainVariable {
    return { name, value: name, enabled: true, secret: false };
}

/** Marks each text with the place it was written at. */
const MARK: WriterAt = (place) => (text) => {
    const folders = place.folders.map(([first]) => first?.name ?? '');
    const where = [...folders, place.collection[0]?.name ?? '', place.environmentId ?? ''];

    return `${text}@${where.join('/')}`;
};

const ITEM = {
    kind: 'request' as const,
    name: 'uno',
    tags: [],
    body: {
        url: 'u',
        query: [{ key: 'k', value: 'v', enabled: true, schema: 's', description: 'd' }],
        scripts: { pre: 'x' },
        timeoutMs: 3,
    },
};

const WORKSPACE: WorkspaceData = {
    name: 'Tienda',
    auth: { type: 'bearer', token: 't' },
    connections: [
        createConnection({ id: 'feed', name: 'Feed', url: 'ws://a', environmentId: 'prod' }),
    ],
    environments: [],
    globals: [],
    docs: [],
    collections: [
        {
            name: 'API',
            settings: {
                variables: [variable('root')],
                headers: [{ key: 'X', value: '1', enabled: true }],
                auth: { type: 'bearer', token: 't' },
                responses: [{ name: 'a', status: '401', contentType: '', body: 'b', schema: 's' }],
            },
            items: [],
            folders: [
                {
                    name: 'a',
                    settings: { variables: [variable('outer')], headers: [] },
                    items: [],
                    folders: [
                        {
                            name: 'b',
                            settings: { variables: [variable('inner')], headers: [] },
                            folders: [],
                            items: [ITEM],
                        },
                    ],
                },
            ],
        },
    ],
};

describe('a workspace with values written into what it sends', () => {
    const written = workspaceWithValues(WORKSPACE, MARK);
    const [collection] = written.collections;

    it('writes an item with the folders above it, the closest first, and its collection', () => {
        const item = collection?.folders[0]?.folders[0]?.items[0];

        expect(item?.body).toEqual({
            url: 'u@inner/outer/root/',
            query: [
                {
                    key: 'k@inner/outer/root/',
                    value: 'v@inner/outer/root/',
                    enabled: true,
                    schema: 's',
                    description: 'd@inner/outer/root/',
                },
            ],
            scripts: { pre: 'x' },
            timeoutMs: 3,
        });
        expect(item?.name).toBe('uno');
    });

    it('writes the lines and the auth of a level, never the variables it declares', () => {
        expect(collection?.settings.headers[0]?.value).toBe('1@root/');
        expect(collection?.settings.auth).toMatchObject({ token: 't@root/' });
        expect(collection?.settings.variables).toEqual([variable('root')]);
        expect(collection?.settings.responses?.[0]).toMatchObject({
            body: 'b@root/',
            schema: 's',
        });
        expect(written.auth).toMatchObject({ token: 't@/' });
    });

    /** Where the path starts is the servers' to say, so a resolved document keeps the same paths. */
    it('keeps what stands before the path and writes the rest', () => {
        const asked: string[] = [];
        const tagged = workspaceWithValues(
            {
                ...WORKSPACE,
                collections: [
                    {
                        name: 'API',
                        settings: { variables: [], headers: [] },
                        folders: [],
                        items: [{ ...ITEM, body: { url: '{{baseUrl}}/a/{{id}}' } }],
                    },
                ],
            },
            () => (text) => {
                asked.push(text);

                return text.replace('{{id}}', '7').replace('{{baseUrl}}', 'https://x.test/v1');
            },
        );

        expect(tagged.collections[0]?.items[0]?.body).toEqual({ url: '{{baseUrl}}/a/7' });
        // The head is still asked for: a name with no value there is told like any other.
        expect(asked).toContain('{{baseUrl}}');
        expect(tagged.valuesWritten).toBe(true);
    });

    it('writes the docs and descriptions, with the variables of the one collection', () => {
        const [only] = WORKSPACE.collections;
        const said = workspaceWithValues(
            {
                ...WORKSPACE,
                description: 'w',
                docs: [{ name: 'start.md', title: 't', text: 'x', body: 'b' }],
                collections: [
                    {
                        name: 'API',
                        settings: {
                            description: 'c',
                            variables: [variable('root')],
                            headers: [],
                        },
                        folders: [],
                        items: only?.items ?? [],
                    },
                ],
            },
            MARK,
        );

        expect(said.description).toBe('w@root/');
        expect(said.docs).toEqual([
            { name: 'start.md', title: 't@root/', text: 'x@root/', body: 'b@root/' },
        ]);
        expect(said.collections[0]?.settings.description).toBe('c@root/');
    });

    /** With two collections a name of one could be another thing in the other. */
    it('reads no collection into the words of a workspace that holds several', () => {
        const [only] = WORKSPACE.collections;
        const said = workspaceWithValues(
            { ...WORKSPACE, description: 'w', collections: only ? [only, only] : [] },
            MARK,
        );

        expect(said.description).toBe('w@/');
    });

    it('writes a connection with the environment it names', () => {
        expect(written.connections[0]?.url).toBe('ws://a@/prod');
    });
});
