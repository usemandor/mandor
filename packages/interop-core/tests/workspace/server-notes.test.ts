import { createConnection, type Environment, type Variable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { environmentServerNoteOf } from '../../src/workspace/server-notes.js';
import type { UnkeptLevels } from '../../src/workspace/unkept-parts.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';
import { outlineNodeSchema, workspaceOutline } from '../../src/workspace/workspace-outline.js';

const ADDRESS: Variable = {
    name: 'baseUrl',
    value: 'https://api.test',
    enabled: true,
    secret: false,
};

const RULES: UnkeptLevels = {
    collection: {},
    folder: {},
    asServer: {
        connection: 'connectionAsServer',
        environment: 'environmentAsServer',
        noAddress: 'noServerAddress',
    },
    docs: 'docInDescription',
    environments: 'disabledVariablesDropped',
};

function environment(id: string, variables: Variable[]): Environment {
    return { id, name: id, variables };
}

const DATA: WorkspaceData = {
    name: 'Pasarela',
    connections: [createConnection({ id: 'c', name: 'C', url: 'wss://a.test' })],
    environments: [
        environment('staging', [ADDRESS, { ...ADDRESS, name: 'token', enabled: false }]),
        environment('vacio', [{ ...ADDRESS, name: 'host' }]),
    ],
    globals: [],
    docs: [{ name: 'uso.md', title: 'Uso', text: 'Así.', body: 'Así.' }],
    collections: [],
};

describe('what the outline says of what leaves as a server', () => {
    it('says what it keeps of an environment and of a connection, and why one with no address does not leave', () => {
        const nodes = workspaceOutline(DATA, {}, RULES);

        expect(nodes.map(({ id, reason, unkept }) => ({ id, reason, unkept }))).toEqual([
            { id: 'connection/c', reason: undefined, unkept: ['connectionAsServer'] },
            {
                id: 'environment/staging',
                reason: undefined,
                unkept: ['environmentAsServer', 'disabledVariablesDropped'],
            },
            { id: 'environment/vacio', reason: 'noServerAddress', unkept: undefined },
            { id: 'doc/uso.md', reason: undefined, unkept: ['docInDescription'] },
        ]);
        expect(nodes.every((node) => outlineNodeSchema.safeParse(node).success)).toBe(true);
    });

    it('says nothing for a format that keeps them as they are', () => {
        const nodes = workspaceOutline(DATA, {});

        expect(nodes.flatMap(({ reason, unkept }) => [reason, unkept]).filter(Boolean)).toEqual([]);
    });

    it('leaves the word to a format that has no place for environments at all', () => {
        const [barred] = workspaceOutline(
            { ...DATA, connections: [], docs: [] },
            { environment: 'noVariables' },
            RULES,
        ).slice(1);

        expect(barred?.reason).toBe('noVariables');
    });

    it('writes an environment with no address when the format does not ask for one', () => {
        const bare = environment('vacio', []);

        expect(environmentServerNoteOf(bare, { environment: 'environmentAsServer' })).toEqual({
            unkept: ['environmentAsServer'],
        });
        expect(environmentServerNoteOf(bare)).toEqual({ unkept: [] });
    });
});
