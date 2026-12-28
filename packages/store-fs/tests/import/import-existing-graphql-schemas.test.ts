import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { fingerprintOf } from '@mandor/interop-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createWorkspace, savedGraphqlSchemaFiles, writeRepoTree } from '../../src/index.js';
import { existingResourcesOf } from '../../src/import/import-existing.js';
import { putSavedGraphqlSchema } from '../../src/saved-graphql-schema/write-saved-graphql-schema.js';

const origin = { kind: 'mandor', sourceId: 'otra', fingerprint: 'f1' } as const;

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-existing-graphql-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'tienda', name: 'Tienda', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function schemasSeen() {
    return (await existingResourcesOf(root, 'tienda')).filter(
        (resource) => resource.place === 'graphql-schema',
    );
}

describe('the GraphQL schemas existingResourcesOf sees', () => {
    it('sees an imported schema with the fingerprint of what it holds now', async () => {
        await putSavedGraphqlSchema(root, 'tienda', { id: 'saga', name: 'Saga', sdl: 'a', origin });

        expect(await schemasSeen()).toEqual([
            {
                place: 'graphql-schema',
                route: 'saga',
                name: 'Saga',
                origin,
                fingerprint: fingerprintOf({ name: 'Saga', sdl: 'a' }),
            },
        ]);
    });

    it('reads no SDL of a schema a person saved: there is no import to compare it with', async () => {
        await putSavedGraphqlSchema(root, 'tienda', { id: 'saga', name: 'Saga', sdl: 'a' });

        expect(await schemasSeen()).toEqual([
            {
                place: 'graphql-schema',
                route: 'saga',
                name: 'Saga',
                origin: undefined,
                fingerprint: undefined,
            },
        ]);
    });

    it('takes an SDL it cannot read for one a person changed, so no import writes over it', async () => {
        const files = savedGraphqlSchemaFiles(root, 'tienda', 'saga');

        await putSavedGraphqlSchema(root, 'tienda', { id: 'saga', name: 'Saga', sdl: 'a', origin });
        await rm(files.sdl);
        await mkdir(files.sdl);

        expect((await schemasSeen())[0]?.fingerprint).toBeUndefined();
    });
});
