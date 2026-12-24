import type { ImportResource, InteropFormat } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import {
    asyncapiFormat,
    brunoFormat,
    insomniaFormat,
    mandorFormatFor,
    openapiFormat,
    postmanFormat,
} from '../../src/index.js';
import {
    asyncapiFolders,
    asyncapiMessages,
    brunoFolders,
    brunoRequests,
    insomniaFolders,
    insomniaRequests,
    mandorFolders,
    mandorRequests,
    type NamedDocument,
    openapiFolders,
    openapiRequests,
    postmanFolders,
    postmanRequests,
} from './support/documents-named.js';

/** What a collection and its folders name their own files, which no child may be filed under. */
const KEPT = ['collection', 'collections', 'folder'];

const LONG = 'ñ'.repeat(400);

/** No name at all, none an id can keep, one of Windows, one of ours, alike but for the case. */
const SPOKEN = [
    '🚀',
    '***',
    'con',
    'Collection',
    'collection',
    'Collections',
    'Folder',
    'Users',
    'users',
    'É',
    'e\u0301',
    LONG,
    `${LONG}x`,
];
const NAMES = ['', ' ', ...SPOKEN];

type Case = [string, InteropFormat, NamedDocument, readonly string[]];

/** The bundle is written by Mandor, where nothing goes without a name, and refuses one that does. */
const MANDOR = mandorFormatFor('sync');

const REQUESTS: Case[] = [
    ['postman', postmanFormat, postmanRequests, [...NAMES, ...NAMES]],
    ['insomnia', insomniaFormat, insomniaRequests, [...NAMES, ...NAMES]],
    ['bruno', brunoFormat, brunoRequests, [...NAMES, ...NAMES]],
    ['openapi', openapiFormat, openapiRequests, [...NAMES, ...NAMES]],
    ['asyncapi', asyncapiFormat, asyncapiMessages, [...NAMES, ...NAMES]],
    ['mandor', MANDOR, mandorRequests, [...SPOKEN, ...SPOKEN]],
];

/** A tag that is said twice is one folder, and one with no name opens none. */
const FOLDERS: Case[] = [
    ['postman', postmanFormat, postmanFolders, [...NAMES, ...NAMES]],
    ['insomnia', insomniaFormat, insomniaFolders, [...NAMES, ...NAMES]],
    ['bruno', brunoFormat, brunoFolders, [...NAMES, ...NAMES]],
    ['openapi', openapiFormat, openapiFolders, SPOKEN],
    ['asyncapi', asyncapiFormat, asyncapiFolders, SPOKEN],
    ['mandor', MANDOR, mandorFolders, [...SPOKEN, ...SPOKEN]],
];

async function broughtBy([, format, documentOf, names]: Case, place: ImportResource['place']) {
    const codec = await format.load();
    const { resources } = await codec.read(documentOf(names), 'workspace');

    return resources.filter((resource) => resource.place === place);
}

/** Every one of them has a name to show and a file of its own that no other thing is. */
function expectApart(brought: readonly ImportResource[], names: readonly string[]): void {
    const routes = brought.map((resource) => resource.route);
    const leaves = routes.map((route) => route.slice(route.lastIndexOf('/') + 1));

    expect(brought).toHaveLength(names.length);
    expect(new Set(routes).size).toBe(names.length);
    expect(leaves.filter((leaf) => KEPT.includes(leaf))).toEqual([]);
    expect(brought.filter((resource) => resource.name.trim() === '')).toEqual([]);
}

describe('a document with names of any kind', () => {
    it.each(REQUESTS)('%s brings every request, each on its own file', async (...each) => {
        expectApart(await broughtBy(each, 'item'), each[3]);
    });

    it.each(FOLDERS)('%s brings every folder, each on its own directory', async (...each) => {
        expectApart(await broughtBy(each, 'folder'), each[3]);
    });

    it.each(['', ' '])('is called something when its title is %j', async (title) => {
        const formats: [InteropFormat, NamedDocument][] = [
            [postmanFormat, postmanRequests],
            [insomniaFormat, insomniaRequests],
            [brunoFormat, brunoRequests],
            [openapiFormat, openapiRequests],
            [asyncapiFormat, asyncapiMessages],
        ];

        for (const [format, documentOf] of formats) {
            const files = documentOf(['Lista']).map((file) => ({
                ...file,
                text: file.text.replace(/"(?:Tienda|Pasarela)"/u, JSON.stringify(title)),
            }));
            const read = await (await format.load()).read(files, 'workspace');
            const collection = read.resources.find((resource) => resource.place === 'collection');

            expect(read.name, format.id).toMatch(/\S/u);
            expect(collection?.name, format.id).toMatch(/\S/u);
        }
    });
});
