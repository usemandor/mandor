import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { InteropFile, InteropFormat, WorkspaceData } from '@mandor/interop-core';
import { applyImportPlan, buildImportPlan, createWorkspace, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    ALL_FORMATS,
    WRITING_FORMATS,
} from '../../../../../packages/interop-formats/tests/conformance/all-formats.js';
import { FULL_ASYNC_WORKSPACE } from '../../../../../packages/interop-formats/tests/conformance/full-async-workspace.js';
import { FULL_SYNC_WORKSPACE } from '../../../../../packages/interop-formats/tests/conformance/full-sync-workspace.js';
import { APP_IMPORTS } from '../../../src/import/app-imports.js';
import type { AppName } from '../../../src/repos/app-names.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-twice-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const KINDS: Record<AppName, 'sync' | 'async'> = { request: 'sync', realtime: 'async' };

/** A note has no claim and globals are merged: neither is ever told unchanged. */
const UNTOLD: ReadonlySet<string> = new Set(['doc', 'globals']);

/** A new workspace of the app, to import files of one format into. */
async function workspaceOf(app: AppName, format: InteropFormat) {
    const codec = await format.load();
    const ask = {
        ...APP_IMPORTS[app],
        scope: 'workspace',
        workspaceId: 'shop',
        held: new Map(),
    } as const;

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: KINDS[app] });

    async function planOf(files: readonly InteropFile[]) {
        return (await buildImportPlan(root, await codec.read(files, 'workspace'), ask)).plan;
    }

    async function bring(files: readonly InteropFile[]) {
        const plan = await planOf(files);

        await applyImportPlan(root, 'shop', plan);

        return plan;
    }

    return { planOf, bring };
}

/** Imports the files into a new workspace, and says what a second import would change. */
async function broughtAgain(
    app: AppName,
    format: InteropFormat,
    files: readonly InteropFile[],
): Promise<string[]> {
    const workspace = await workspaceOf(app, format);

    await workspace.bring(files);

    const again = await workspace.planOf(files);

    return again.entries
        .filter((each) => !UNTOLD.has(each.place) && each.leftOut === undefined)
        .filter((each) => each.unchanged !== true)
        .map((each) => `${each.class} ${each.place} ${each.route}`);
}

async function written(format: InteropFormat, data: WorkspaceData): Promise<InteropFile[]> {
    const codec = await format.load();

    return codec
        .documentsOf(data)
        .map((file) => ({ path: file.path, text: codec.textOf(file.document) }));
}

async function fixture(folder: string, name: string): Promise<InteropFile> {
    const path = fileURLToPath(
        new URL(
            `../../../../../packages/interop-formats/tests/${folder}/fixtures/${name}`,
            import.meta.url,
        ),
    );

    return { path: name, text: await readFile(path, 'utf8') };
}

const SAMPLES: Record<AppName, WorkspaceData> = {
    request: FULL_SYNC_WORKSPACE,
    realtime: FULL_ASYNC_WORKSPACE,
};

/** Every app with each format of its list that writes. */
const WRITTEN = (['request', 'realtime'] as const).flatMap((app) =>
    APP_IMPORTS[app].formats
        .filter(({ id }) => WRITING_FORMATS.some((entry) => entry.format.id === id))
        .map((format) => [app, format.id, format] as const),
);

const FIXTURES = ALL_FORMATS.flatMap(({ folder, format, fixtures }) =>
    fixtures
        // Earlier versions of a Postman collection are turned away, so nothing comes in.
        .filter((name) => !/collection-v(1|2\.0)\./.test(name))
        .map((name) => [format.id, name, folder] as const),
);

function appOf(format: string, name: string): AppName {
    return format === 'asyncapi' || name.startsWith('async-') ? 'realtime' : 'request';
}

function formatOf(app: AppName, id: string): InteropFormat {
    const found = APP_IMPORTS[app].formats.find((each) => each.id === id);

    if (found === undefined) {
        throw new Error(`${app} reads no ${id}`);
    }

    return found;
}

const SCHEMA = { type: 'object', properties: { a: { type: 'string' } } };
const WIDER = { type: 'object', properties: { ...SCHEMA.properties, b: { type: 'string' } } };

/** One answer in two media types, the two with one schema. */
function twoTypes(schema: unknown): Record<string, unknown> {
    return { 'application/json': { schema }, 'application/xml': { schema } };
}

function operation(content: Record<string, unknown>): InteropFile {
    const responses = { 200: { description: 'x', content } };
    const document = {
        openapi: '3.0.3',
        info: { title: 'T', version: '1' },
        servers: [{ url: 'http://x.test' }],
        paths: { '/p': { get: { operationId: 'p', summary: 'P', responses } } },
    };

    return { path: 'openapi.json', text: JSON.stringify(document) };
}

/** Shapes that give two examples of one request the same name. */
const SAME_STATUS: [string, Record<string, unknown>][] = [
    ['JSON and XML', { 'application/json': { schema: SCHEMA }, 'application/xml': {} }],
    ['JSON and CSV', { 'application/json': { schema: SCHEMA }, 'text/csv': { schema: SCHEMA } }],
    [
        'JSON and problem',
        { 'application/json': { schema: SCHEMA }, 'application/problem+json': { schema: SCHEMA } },
    ],
    [
        'named examples',
        {
            'application/json': {
                schema: SCHEMA,
                examples: { 'a/b': { value: { a: '1' } }, 'a-b': { value: { a: '2' } } },
            },
        },
    ],
];

describe('the same document imported twice', () => {
    it.each(WRITTEN)('changes nothing of %s, written in %s', async (app, _id, format) => {
        expect(await broughtAgain(app, format, await written(format, SAMPLES[app]))).toEqual([]);
    });

    it.each(FIXTURES)('changes nothing of the %s document %s', async (id, name, folder) => {
        const app = appOf(id, name);
        const files = [await fixture(folder, name)];

        expect(await broughtAgain(app, formatOf(app, id), files)).toEqual([]);
    });

    it.each(SAME_STATUS)('changes nothing of a response in %s', async (_name, content) => {
        const openapi = formatOf('request', 'openapi');

        expect(await broughtAgain('request', openapi, [operation(content)])).toEqual([]);
    });
});

describe('reimporting a response of two media types', () => {
    /** What the file of the only request of the workspace says. */
    async function requestFile(): Promise<{ path: string; text: string }> {
        const names = await readdir(root, { recursive: true });
        const texts = await Promise.all(
            names
                .filter((name) => name.endsWith('.yaml'))
                .map(async (name) => {
                    const path = join(root, name);

                    return { path, text: await readFile(path, 'utf8') };
                }),
        );
        const found = texts.find(({ text }) => text.includes('operationId: p'));

        expect(found).toBeDefined();

        return found ?? { path: '', text: '' };
    }

    async function imported() {
        const workspace = await workspaceOf('request', formatOf('request', 'openapi'));

        await workspace.bring([operation(twoTypes(SCHEMA))]);

        return workspace;
    }

    it('gives a new field to the two examples', async () => {
        const workspace = await imported();

        await workspace.bring([operation(twoTypes(WIDER))]);

        const { text } = await requestFile();

        // Once in the schema each example keeps.
        expect(text.match(/"b": \{/g)).toHaveLength(2);
    });

    it('takes the example of a type the document drops, and keeps what the status says', async () => {
        const workspace = await imported();

        await workspace.bring([operation({ 'application/json': { schema: SCHEMA } })]);

        const { text } = await requestFile();

        expect(text).not.toContain('application/xml');
        // Alone in its status, the answer says it as its own.
        expect(text).toContain('description: x');
    });

    it('keeps an example a person edited, and says so', async () => {
        const workspace = await imported();
        const before = await requestFile();

        await writeFile(before.path, before.text.replace('"a": "string"', '"a": "mine"'));

        const plan = await workspace.bring([operation(twoTypes(WIDER))]);

        expect(plan.entries.filter((each) => each.edited === true)).toHaveLength(1);
        expect((await requestFile()).text).toContain('"a": "mine"');
    });
});
