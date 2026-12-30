import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ImportResource, InteropRead } from '@mandor/interop-core';
import { createEnvironment } from '@mandor/schema';

import {
    applyImportPlan,
    buildImportPlan,
    createWorkspace,
    heldOf,
    writeDoc,
    writeEnvironment,
    writeGlobals,
    writeRepoTree,
    type HeldSecrets,
} from '../../src/index.js';

const origin = { kind: 'asyncapi', sourceId: 'pasarela' } as const;

const KEEPS = { stores: ['message', 'connection'], folderSettings: [] } as const;

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-build-plan-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'pasarela', name: 'Pasarela', kind: 'async' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function resource(place: ImportResource['place'], fields: Record<string, unknown>): ImportResource {
    return {
        place,
        itemKind: null,
        route: 'produccion',
        name: 'produccion',
        fields,
        origin,
        degradations: [],
    };
}

const CONNECTION = resource('connection', {
    name: 'produccion',
    url: 'wss://pasarela.example/v1',
    transport: 'websocket',
    headers: [],
});

function secretEnvironment(value: string): ImportResource {
    return resource('environment', {
        name: 'produccion',
        variables: [{ name: 'token', value, enabled: true, secret: true }],
    });
}

function readOf(...resources: ImportResource[]): InteropRead {
    return { name: 'Pasarela', resources };
}

function classesOf(entries: readonly { class: string }[]): string[] {
    return entries.map((entry) => entry.class);
}

describe('buildImportPlan', () => {
    it('compares with nothing when no workspace is named: all the document brings is new', async () => {
        const built = await buildImportPlan(root, readOf(CONNECTION), {
            ...KEEPS,
            scope: 'workspace',
            held: new Map(),
        });

        expect(built.name).toBe('Pasarela');
        expect(classesOf(built.plan.entries)).toEqual(['add']);
    });

    it('compares with the workspace it names: what the same source wrote is an update', async () => {
        const ask: Parameters<typeof buildImportPlan>[2] = {
            ...KEEPS,
            scope: 'workspace',
            workspaceId: 'pasarela',
            held: new Map(),
        };
        const first = await buildImportPlan(root, readOf(CONNECTION), ask);

        await applyImportPlan(root, 'pasarela', first.plan);

        const again = await buildImportPlan(root, readOf(CONNECTION), ask);

        expect(classesOf(again.plan.entries)).toEqual(['update']);
    });

    it('holds the values of the secrets apart, and the plan carries them blank', async () => {
        const held: HeldSecrets = new Map();
        const environment = secretEnvironment('s3cr3t');
        const built = await buildImportPlan(root, readOf(environment), {
            ...KEEPS,
            scope: 'workspace',
            held,
        });

        expect(heldOf(held, environment)).toEqual([{ name: 'token', value: 's3cr3t' }]);
        expect(JSON.stringify(built.plan)).not.toContain('s3cr3t');
    });

    it('finds the values it held for an environment that had to go to another place', async () => {
        const held: HeldSecrets = new Map();
        const mine = createEnvironment({ id: 'produccion', name: 'produccion' });

        await writeEnvironment(root, 'pasarela', mine);

        const built = await buildImportPlan(root, readOf(secretEnvironment('s3cr3t')), {
            ...KEEPS,
            scope: 'collection',
            workspaceId: 'pasarela',
            held,
        });
        const [entry] = built.plan.entries;

        expect(entry).toMatchObject({ route: 'produccion-2', name: 'produccion (Pasarela)' });
        expect(heldOf(held, { place: 'environment', route: entry?.route ?? '' })).toEqual([
            { name: 'token', value: 's3cr3t' },
        ]);
    });

    it('leaves out what the scope does not cover, on both sides of the difference', async () => {
        const doc = { ...resource('doc', { text: '# Hola' }), route: 'guia.md' };

        await writeDoc(root, 'pasarela', 'otra.md', '# Otra');

        const built = await buildImportPlan(root, readOf(CONNECTION, doc), {
            ...KEEPS,
            scope: 'collection',
            workspaceId: 'pasarela',
            held: new Map(),
        });

        expect(built.plan.entries.map(({ place }) => place)).toEqual(['connection']);
    });

    it('plans one half alone, and still says what its document wrote there and carries no more', async () => {
        const ask = { ...KEEPS, scope: 'collection', workspaceId: 'pasarela' } as const;
        const item = { ...resource('collection', { name: 'produccion' }), route: 'api' };
        const first = await buildImportPlan(root, readOf(CONNECTION, item), {
            ...ask,
            held: new Map(),
        });

        await applyImportPlan(root, 'pasarela', first.plan);

        const inside = await buildImportPlan(root, readOf(item), {
            ...ask,
            half: 'inside',
            held: new Map(),
        });
        const beside = await buildImportPlan(root, readOf(item), {
            ...ask,
            half: 'beside',
            held: new Map(),
        });

        expect(inside.plan.entries.map((entry) => [entry.place, entry.class])).toEqual([
            ['collection', 'update'],
        ]);
        expect(beside.plan.entries.map((entry) => [entry.place, entry.class])).toEqual([
            ['connection', 'removal'],
        ]);
    });

    it('asks the whole document who calls a model before one half proposes to remove it', async () => {
        const ask = { ...KEEPS, workspaceId: 'pasarela', scope: 'collection' } as const;
        const item = { ...resource('collection', { name: 'produccion' }), route: 'api' };
        const model = { ...resource('model', { schema: '{}' }), route: 'Money', name: 'Money' };
        const first = await buildImportPlan(root, readOf(item, model), {
            ...ask,
            held: new Map(),
        });

        await applyImportPlan(root, 'pasarela', first.plan);

        const beside = await buildImportPlan(root, readOf(item), {
            ...ask,
            half: 'beside',
            held: new Map(),
        });

        expect(beside.plan.entries.map((entry) => [entry.route, entry.class])).toEqual([
            ['Money', 'removal'],
        ]);
    });

    it('keeps out a leaf the app has no place for, and says why', async () => {
        const built = await buildImportPlan(root, readOf(CONNECTION), {
            stores: ['request'],
            folderSettings: [],
            scope: 'workspace',
            held: new Map(),
        });

        expect(built.plan.entries[0]).toMatchObject({
            selected: false,
            leftOut: { code: 'leftOutConnections' },
        });
    });

    it('names a doc as the app will: by its front matter title, else by its file name', async () => {
        function doc(route: string, text: string, name: string): ImportResource {
            return { ...resource('doc', { text }), route, name };
        }

        const built = await buildImportPlan(
            root,
            readOf(
                doc('guia.md', '---\ntitle: Guía de uso\n---\n# Hola', 'Name of the document'),
                doc('notas.md', '# Sin front matter', 'Name of the document'),
                doc('numero.md', '---\ntitle: 7\n---\nx', 'Name of the document'),
            ),
            { ...KEEPS, scope: 'workspace', held: new Map() },
        );

        expect(built.plan.entries.map(({ name }) => name)).toEqual(['Guía de uso', 'notas', '7']);
        expect(built.plan.entries.map(({ resource }) => resource?.name)).toEqual([
            'Guía de uso',
            'notas',
            '7',
        ]);
    });

    it('does not use the title a document gives its doc: the text is what the app reads', async () => {
        const named: ImportResource = {
            ...resource('doc', { text: '---\ntitle: Del texto\n---\n' }),
            route: 'a.md',
            name: 'Del archivo',
        };
        const built = await buildImportPlan(root, readOf(named), {
            ...KEEPS,
            scope: 'workspace',
            held: new Map(),
        });

        expect(built.plan.entries[0]?.name).toBe('Del texto');
        expect(built.plan.entries[0]?.resource?.fields).toEqual(named.fields);
    });

    it('tells of a global the origin already has with another value', async () => {
        await writeGlobals(root, {
            variables: [{ name: 'host', value: 'mine', enabled: true, secret: false }],
        });

        const globals = resource('globals', {
            variables: [{ name: 'host', value: 'theirs', enabled: true, secret: false }],
        });
        const built = await buildImportPlan(root, readOf(globals), {
            ...KEEPS,
            scope: 'workspace',
            held: new Map(),
        });

        expect(built.plan.entries[0]?.resource?.degradations).toEqual([
            expect.objectContaining({ code: 'globalsKept' }),
        ]);
    });
});
