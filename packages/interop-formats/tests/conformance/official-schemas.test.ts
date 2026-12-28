import { readFileSync } from 'node:fs';

import { workspaceDataInScope, type FormatFile, type WorkspaceData } from '@mandor/interop-core';
import { compileSchema, loadSchemaChecker, validateValue } from '@mandor/validate';
import { beforeAll, describe, expect, it } from 'vitest';

import { parseAsyncapiDocument } from '../../src/asyncapi/document/parse-asyncapi-document.js';
import { asyncapiCodec } from '../../src/asyncapi/asyncapi-codec.js';
import { documentsOf as brunoDocuments } from '../../src/bruno/export/documents-of.js';
import { documentsOf as insomniaDocuments } from '../../src/insomnia/export/documents-of.js';
import { parseOpenapiDocument } from '../../src/openapi/document/parse-openapi-document.js';
import { openapiCodec } from '../../src/openapi/openapi-codec.js';
import { documentsOf as postmanDocuments } from '../../src/postman/export/documents-of.js';
import { insomniaCollectionSchema } from './official/insomnia-v5.js';
import { FULL_ASYNC_WORKSPACE } from './full-async-workspace.js';
import { FULL_SYNC_WORKSPACE } from './full-sync-workspace.js';
import { OFFICIAL_SAMPLE } from './official/sample-workspace.js';

const OPEN_COLLECTION = 'opencollection.schema.json';

function schemaText(schemaFile: string): string {
    return readFileSync(new URL(`./official/${schemaFile}`, import.meta.url), 'utf8');
}

function issuesAgainst(text: string, document: unknown): string[] {
    const compiled = compileSchema(text);

    if (!compiled.ok) {
        throw new Error('the schema does not compile');
    }

    const issues = validateValue(compiled.schema, document);

    return issues?.map(({ path, message }) => `${path}: ${message}`) ?? ['not checked'];
}

function issuesOf(schemaFile: string, document: unknown): string[] {
    return issuesAgainst(schemaText(schemaFile), document);
}

/** A part of OpenCollection: Bruno keeps each folder, request and environment in its own file. */
function issuesOfPart(part: string, document: unknown): string[] {
    const { $defs } = JSON.parse(schemaText(OPEN_COLLECTION)) as { $defs: unknown };

    return issuesAgainst(JSON.stringify({ $ref: `#/$defs/${part}`, $defs }), document);
}

/** Where a file of Bruno sits: in the directory of environments of its collection, which a sample of several keeps under the collection. */
function partOfBrunoFile(path: string): string {
    if (path.split('/').at(-2) === 'environments') {
        return 'Environment';
    }

    return path.endsWith('folder.yml') ? 'Folder' : 'Item';
}

function pathsOf(files: readonly FormatFile[], suffix: string): FormatFile[] {
    return files.filter(({ path }) => path.endsWith(suffix));
}

/** The small sample each schema was first written against, and the full one every app field is in. */
const SAMPLES: readonly (readonly [string, WorkspaceData])[] = [
    ['the minimal sample', OFFICIAL_SAMPLE],
    ['the full sample of Request', FULL_SYNC_WORKSPACE],
];

describe.each(SAMPLES)(
    'what a format writes of %s against the schema of the format',
    (_name, sample) => {
        beforeAll(async () => {
            await loadSchemaChecker();
        });

        it('postman: every collection meets the schema 2.1 Postman publishes', () => {
            const files = pathsOf(postmanDocuments(sample), '.postman_collection.json');

            expect(files).not.toEqual([]);

            for (const { document } of files) {
                expect(issuesOf('postman-collection-2.1.schema.json', document)).toEqual([]);
            }
        });

        it('bruno: the collection meets the schema OpenCollection publishes', () => {
            const files = pathsOf(brunoDocuments(sample), 'opencollection.yml');

            expect(files).not.toEqual([]);

            for (const { document } of files) {
                expect(issuesOf(OPEN_COLLECTION, document)).toEqual([]);
            }
        });

        it('bruno: every other file meets its part of that schema', () => {
            const files = pathsOf(brunoDocuments(sample), '.yml').filter(
                ({ path }) => !path.endsWith('opencollection.yml'),
            );

            expect(files.map(({ path }) => partOfBrunoFile(path))).toEqual(
                expect.arrayContaining(['Environment', 'Folder', 'Item']),
            );

            for (const { path, document } of files) {
                expect({ path, issues: issuesOfPart(partOfBrunoFile(path), document) }).toEqual({
                    path,
                    issues: [],
                });
            }
        });

        it('insomnia: every collection reads with the shapes Insomnia reads it with', () => {
            const files = insomniaDocuments(sample);

            expect(files).not.toEqual([]);

            for (const { document } of files) {
                expect(insomniaCollectionSchema.safeParse(document).error?.issues).toBeUndefined();
            }
        });

        it('insomnia: nothing it writes is a key Insomnia drops', () => {
            for (const { document } of insomniaDocuments(sample)) {
                expect(insomniaCollectionSchema.parse(document)).toEqual(document);
            }
        });

        it('openapi: every collection leaves as a document the official validator accepts, with no warning', async () => {
            for (const collection of sample.collections) {
                const cut = workspaceDataInScope(
                    { ...sample, collections: [collection] },
                    'collection',
                );

                for (const { document } of openapiCodec.documentsOf(cut)) {
                    const { notes } = await parseOpenapiDocument(openapiCodec.textOf(document));

                    expect({ collection: collection.name, notes }).toEqual({
                        collection: collection.name,
                        notes: [],
                    });
                }
            }
        });
    },
);

describe('what a format writes of the full sample of Realtime, against the format', () => {
    it('asyncapi: every collection leaves as a document the official parser accepts', async () => {
        for (const collection of FULL_ASYNC_WORKSPACE.collections) {
            const cut = workspaceDataInScope(
                { ...FULL_ASYNC_WORKSPACE, collections: [collection] },
                'collection',
            );
            const documents = asyncapiCodec.documentsOf(cut);

            expect(documents).toHaveLength(1);

            for (const { document } of documents) {
                await expect(
                    parseAsyncapiDocument(asyncapiCodec.textOf(document)),
                ).resolves.toBeTruthy();
            }
        }
    });
});

describe('what a format writes of the minimal sample, beyond the schema', () => {
    it('insomnia: the environments travel inside the collection', () => {
        const [file] = insomniaDocuments(OFFICIAL_SAMPLE);
        const parsed = insomniaCollectionSchema.parse(file?.document);

        expect(parsed.environments?.subEnvironments?.map(({ name }) => name)).toEqual(['Prod']);
    });
});
