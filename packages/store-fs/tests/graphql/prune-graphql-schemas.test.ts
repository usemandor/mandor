import { mkdir, mkdtemp, readdir, rm, truncate, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    readGraphqlSchemaCache,
    writeGraphqlSchemaCache,
} from '../../src/graphql/graphql-schema-cache.js';
import { graphqlSchemaDir, graphqlSchemaFile } from '../../src/graphql/graphql-schema-path.js';
import { pruneGraphqlSchemas } from '../../src/graphql/prune-graphql-schemas.js';

const MIB = 1024 * 1024;
const CACHE = {
    fetchedAt: '2026-10-01T14:02:00.000Z',
    introspection: { __schema: { queryType: { name: 'Query' } } },
};

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-schema-prune-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function keyOf(letter: string): string {
    return letter.repeat(64);
}

function dir(): string {
    return graphqlSchemaDir(root, 'payments');
}

function fileOf(letter: string): string {
    return graphqlSchemaFile(root, 'payments', keyOf(letter));
}

/** A schema kept long ago: the hour of its last use, in seconds since the epoch. */
async function usedAt(letter: string, seconds: number): Promise<void> {
    await utimes(fileOf(letter), seconds, seconds);
}

/** A schema that weighs what it says without taking the disk: a sparse file. */
async function keptWeighing(letter: string, bytes: number, seconds: number): Promise<void> {
    await mkdir(dir(), { recursive: true });
    await writeFile(fileOf(letter), '');
    await truncate(fileOf(letter), bytes);
    await usedAt(letter, seconds);
}

async function names(): Promise<string[]> {
    return (await readdir(dir())).sort();
}

/** The budget of a workspace is 256 MiB: two schemas of 200 MiB do not fit, two of 100 MiB do. */
describe('keeping the schemas of a workspace under their budget', () => {
    it('lets the ones used least go when a new one does not fit', async () => {
        await keptWeighing('a', 200 * MIB, 1_000);
        await keptWeighing('b', 200 * MIB, 2_000);

        await writeGraphqlSchemaCache(root, 'payments', keyOf('c'), CACHE);

        expect(await names()).toEqual([`${keyOf('b')}.json`, `${keyOf('c')}.json`]);
    });

    it('keeps every schema while they fit', async () => {
        await keptWeighing('a', 100 * MIB, 1_000);
        await keptWeighing('b', 100 * MIB, 2_000);

        await writeGraphqlSchemaCache(root, 'payments', keyOf('c'), CACHE);

        expect(await names()).toHaveLength(3);
    });

    it('counts a schema read as used: the one read last stays', async () => {
        await writeGraphqlSchemaCache(root, 'payments', keyOf('a'), CACHE);
        await writeGraphqlSchemaCache(root, 'payments', keyOf('b'), CACHE);
        await writeGraphqlSchemaCache(root, 'payments', keyOf('c'), CACHE);
        await usedAt('a', 1_000);
        await usedAt('b', 2_000);

        await readGraphqlSchemaCache(root, 'payments', keyOf('a'));

        const one = JSON.stringify(CACHE).length;

        await pruneGraphqlSchemas(dir(), fileOf('c'), 2 * one);

        expect(await names()).toEqual([`${keyOf('a')}.json`, `${keyOf('c')}.json`]);
    });

    it('keeps the schema just written even when it alone is past the budget', async () => {
        await writeGraphqlSchemaCache(root, 'payments', keyOf('a'), CACHE);
        await writeGraphqlSchemaCache(root, 'payments', keyOf('b'), CACHE);

        await pruneGraphqlSchemas(dir(), fileOf('b'), 1);

        expect(await names()).toEqual([`${keyOf('b')}.json`]);
    });

    it('leaves alone what no hash names: the temporary of a write in course', async () => {
        await writeGraphqlSchemaCache(root, 'payments', keyOf('a'), CACHE);
        await writeFile(join(dir(), `${keyOf('b')}.json.1f2e.tmp`), 'x');

        await pruneGraphqlSchemas(dir(), fileOf('a'), 1);

        expect(await names()).toHaveLength(2);
    });
});
