import { describe, expect, it } from 'vitest';

import type { WorkspaceData, WorkspaceFolderNode } from '@mandor/interop-core';
import { createConnection, createEnvironment, type CollectionItem } from '@mandor/schema';

import { UsageError } from '../../../src/cli/usage-error.js';
import { PARTS, type Tailoring, tailorData } from '../../../src/export/tailor-data.js';

const NOTHING: Tailoring = { title: null, version: null, envs: [], without: [] };
const SCRIPTS = { onResponse: { source: 'log(1)' } };
const EXAMPLES = [{ name: 'ok', status: 200 }];

function item(name: string): CollectionItem {
    return {
        kind: 'request',
        name,
        tags: ['partner'],
        body: { url: '/x', scripts: SCRIPTS, examples: EXAMPLES, description: 'Keeps this' },
    };
}

function level(name: string, inside: Partial<WorkspaceFolderNode> = {}): WorkspaceFolderNode {
    return {
        name,
        settings: {
            description: `About ${name}`,
            variables: [{ name: 'region', value: 'eu', enabled: true, secret: false }],
            headers: [],
            scripts: SCRIPTS,
        },
        folders: [],
        items: [item(`${name} request`)],
        ...inside,
    };
}

const LOCAL = createEnvironment({ id: 'local', name: 'Local', variables: [] });
const PRODUCTION = createEnvironment({ id: 'prod', name: 'Production', variables: [] });

/** A workspace with three levels, two environments, a note and a global. */
function workspace(overrides: Partial<WorkspaceData> = {}): WorkspaceData {
    return {
        name: 'Payments',
        connections: [],
        environments: [LOCAL, PRODUCTION],
        globals: [{ name: 'tenant', value: 'acme', enabled: true, secret: false }],
        docs: [{ name: 'intro.md', title: 'Intro', text: '# Intro', body: '# Intro' }],
        collections: [
            level('Orders', { folders: [level('Public', { folders: [level('Deep')] })] }),
        ],
        ...overrides,
    };
}

function levelsOf(data: WorkspaceData): WorkspaceFolderNode[] {
    const walk = (node: WorkspaceFolderNode): WorkspaceFolderNode[] => [
        node,
        ...node.folders.flatMap(walk),
    ];

    return data.collections.flatMap(walk);
}

describe('the data tailored to a delivery', () => {
    it('is the same data when nothing is asked, and never changes what it is handed', () => {
        const given = workspace();
        const copy = structuredClone(given);

        expect(tailorData(given, NOTHING)).toEqual(given);
        tailorData(given, { ...NOTHING, without: [...PARTS], title: 'X', envs: ['Local'] });
        expect(given).toEqual(copy);
    });

    it('puts the title and the version in place of the name and the version', () => {
        const tailored = tailorData(workspace({ version: '1.0.0' }), {
            ...NOTHING,
            title: 'Payments API',
            version: '3.1.0',
        });

        expect(tailored).toMatchObject({ name: 'Payments API', version: '3.1.0' });
    });

    it('keeps the version the workspace had when none is asked', () => {
        expect(tailorData(workspace({ version: '1.0.0' }), NOTHING).version).toBe('1.0.0');
    });

    it('keeps only the environments asked for, by name or by id, in the order they were', () => {
        expect(tailorData(workspace(), { ...NOTHING, envs: ['Production'] }).environments).toEqual([
            PRODUCTION,
        ]);
        expect(
            tailorData(workspace(), { ...NOTHING, envs: ['prod', 'local'] }).environments,
        ).toEqual([LOCAL, PRODUCTION]);
    });

    it('filters the environments a collection says as servers too', () => {
        const data = workspace({ environments: [], serverEnvironments: [LOCAL, PRODUCTION] });

        expect(tailorData(data, { ...NOTHING, envs: ['Local'] }).serverEnvironments).toEqual([
            LOCAL,
        ]);
    });

    it('names the environments the workspace has when one asked for does not exist', () => {
        const ask = { ...NOTHING, envs: ['Staging'] };

        expect(() => tailorData(workspace(), ask)).toThrow(UsageError);
        expect(() => tailorData(workspace(), ask)).toThrow(
            'No environment is named "Staging". The workspace has: Local, Production.',
        );
        expect(() => tailorData(workspace({ environments: [] }), ask)).toThrow(
            'The workspace has: none.',
        );
    });

    it.each([
        ['scripts', 'scripts'],
        ['examples', 'examples'],
    ] as const)('takes the %s out of every level and every item, and nothing else', (part, key) => {
        const tailored = tailorData(workspace(), { ...NOTHING, without: [part] });

        for (const each of levelsOf(tailored)) {
            expect(each.items[0]?.body).not.toHaveProperty(key);
            expect(each.items[0]?.body).toHaveProperty('description', 'Keeps this');
            expect(each.settings.description).toMatch(/^About /u);
        }

        expect(tailored.docs).toHaveLength(1);
        expect(tailored.environments).toHaveLength(2);
    });

    it('takes the scripts of every level, and of the connections too', () => {
        const connection = createConnection({
            id: 'live',
            name: 'Live',
            url: 'wss://x.test',
            scripts: { onMessage: { source: 'log(2)' } },
        });
        const tailored = tailorData(workspace({ connections: [connection] }), {
            ...NOTHING,
            without: ['scripts'],
        });

        expect(levelsOf(tailored).map((each) => each.settings.scripts)).toEqual([
            undefined,
            undefined,
            undefined,
        ]);
        expect(tailored.connections[0]?.scripts).toBeUndefined();
    });

    it('takes the docs, the environments and the variables out whole', () => {
        const base = workspace({ serverEnvironments: [LOCAL] });

        expect(tailorData(base, { ...NOTHING, without: ['docs'] }).docs).toEqual([]);

        const bare = tailorData(base, { ...NOTHING, without: ['environments'] });

        expect(bare.environments).toEqual([]);
        expect(bare.serverEnvironments).toBeUndefined();

        const plain = tailorData(base, { ...NOTHING, without: ['variables'] });

        expect(plain.globals).toEqual([]);
        expect(levelsOf(plain).map((each) => each.settings.variables)).toEqual([[], [], []]);
    });

    it('takes every part together, whatever order they were written in', () => {
        const all = tailorData(workspace(), { ...NOTHING, without: [...PARTS].reverse() });
        const same = tailorData(workspace(), { ...NOTHING, without: [...PARTS] });

        expect(all).toEqual(same);
        expect(all.docs).toEqual([]);
        expect(all.environments).toEqual([]);
        expect(all.globals).toEqual([]);
        expect(levelsOf(all)[2]?.items[0]?.body).toEqual({ url: '/x', description: 'Keeps this' });
    });
});
