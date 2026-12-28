// A document imported as a workspace and imported again into it: what it wrote there leans on the
// environment and the auth of that workspace, and it goes on leaning on them.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';

import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { testIo } from '../support/test-io.js';

type Version = { server?: string; secured?: boolean; operations?: string[] };

const SERVER = 'https://api.example.com/v1';

const BEARER = {
    security: [{ bearer: [] }],
    components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } } },
};

function openapi({ server, secured, operations = ['a', 'b'] }: Version): unknown {
    const paths = operations.map((name): [string, unknown] => [
        `/${name}`,
        { get: { operationId: name, responses: { '200': { description: 'ok' } } } },
    ]);

    return {
        openapi: '3.1.0',
        info: { title: 'Shop', version: '1.0.0' },
        ...(server === undefined ? {} : { servers: [{ url: server }] }),
        ...(secured === true ? BEARER : {}),
        paths: Object.fromEntries(paths),
    };
}

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
    await initRepo(fixture.root);
});

afterEach(async () => {
    await fixture.stop();
});

async function imported(version: Version, ...into: string[]): Promise<void> {
    const spec = join(dirname(fixture.root), 'shop.json');

    await mkdir(dirname(spec), { recursive: true });
    await writeFile(spec, JSON.stringify(openapi(version)));

    const ran = testIo(['import', spec, ...into], { appData: fixture.appData });
    const code = await runMandor(ran.io);

    expect({ code, said: code === 0 ? '' : ran.err.text() }).toEqual({ code: 0, said: '' });
}

function first(version: Version): Promise<void> {
    return imported(version, '--new-workspace', 'Shop');
}

function again(version: Version): Promise<void> {
    return imported(version, '--workspace', 'Shop');
}

/** Every file of the workspace the first import made, by its path in it. */
async function files(): Promise<Record<string, string>> {
    const all = join(fixture.root, 'workspaces');
    const [made = ''] = (await readdir(all)).filter((name) => name !== 'payments');
    const dir = join(all, made);
    const found = await readdir(dir, { recursive: true, withFileTypes: true });
    const read = found
        .filter((each) => each.isFile())
        .map(async (each) => {
            const file = join(each.parentPath, each.name);
            const path = relative(dir, file).replaceAll('\\', '/');

            return [path, await readFile(file, 'utf8')] as const;
        });

    return Object.fromEntries(await Promise.all(read));
}

function changedIn(before: Record<string, string>, after: Record<string, string>): string[] {
    const paths = new Set([...Object.keys(before), ...Object.keys(after)]);

    return [...paths].filter((path) => before[path] !== after[path]).toSorted();
}

const WRITTEN: [string, Version][] = [
    ['a server and security', { server: SERVER, secured: true }],
    ['a server and no security', { server: SERVER }],
    ['security and no server', { secured: true }],
    ['neither', {}],
];

describe.each(WRITTEN)('a document with %s imported again into its workspace', (_name, version) => {
    it('changes nothing when it is the same', async () => {
        await first(version);

        const before = await files();

        await again(version);

        expect(changedIn(before, await files())).toEqual([]);
    });

    it('brings a new operation alone, leaning like the rest', async () => {
        const wider = { ...version, operations: ['a', 'b', 'c'] };

        await first(version);

        const before = await files();

        await again(wider);

        const after = await files();
        const added = Object.keys(after).filter((path) => before[path] === undefined);

        expect(added).toHaveLength(1);
        expect(after[added[0] ?? '']).toContain('{{baseUrl}}/c');
        expect(after[added[0] ?? '']).not.toContain('auth:');

        const others = changedIn(before, after).filter((path) => path !== added[0]);

        expect(others.filter((path) => !path.endsWith('collection.yaml'))).toEqual([]);
    });
});

describe('a document whose address changed', () => {
    it('takes it to the environment it wrote, and leaves the requests leaning on it', async () => {
        await first({ server: SERVER });

        const before = await files();

        await again({ server: 'https://other.example.com' });

        const after = await files();

        const [environment = '', ...more] = changedIn(before, after).filter((path) =>
            path.startsWith('environments/'),
        );

        expect(more).toEqual([]);
        expect(after[environment]).toContain('https://other.example.com');
        expect(Object.values(after).join('\n')).toContain('{{baseUrl}}/a');
    });
});
