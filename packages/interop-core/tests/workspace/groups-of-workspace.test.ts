import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { groupsOfWorkspace } from '../../src/workspace/groups-of-workspace.js';
import type { WorkspaceData, WorkspaceFolderNode } from '../../src/workspace/workspace-data.js';

const SETTINGS = { variables: [], headers: [] };
const ITEM: CollectionItem = {
    kind: 'request',
    name: 'uno',
    tags: [],
    body: { method: 'GET', url: 'http://a.test' },
};

function folder(name: string, folders: WorkspaceFolderNode[] = []): WorkspaceFolderNode {
    return { name, settings: SETTINGS, folders, items: [] };
}

function workspaceOf(...collections: WorkspaceFolderNode[][]): WorkspaceData {
    return {
        name: 'Tienda',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: collections.map((folders, index) => ({
            name: `C${String(index)}`,
            settings: SETTINGS,
            folders,
            items: [],
        })),
    };
}

describe('the groups of a document', () => {
    it('are one per path, the first collection that names it keeping it', () => {
        const described = { ...folder('Pagos'), settings: { ...SETTINGS, description: 'Uno.' } };
        const groups = groupsOfWorkspace(
            workspaceOf([{ ...described, folders: [folder('Tarjeta')] }], [folder('Pagos')]),
            () => null,
        );

        expect(groups.map(({ description, path }) => [path, description])).toEqual([
            [['Pagos'], 'Uno.'],
            [['Pagos', 'Tarjeta'], undefined],
        ]);
    });

    it('say the scheme their folder declares, by its name, and nothing when it declares none', () => {
        const auth = { type: 'bearer', token: 't' } as const;
        const guarded = { ...folder('Pagos'), settings: { ...SETTINGS, auth } };
        const groups = groupsOfWorkspace(workspaceOf([guarded, folder('Libre')]), () => 'portador');

        expect(groups.map(({ security }) => security)).toEqual([['portador'], null]);
    });

    it('open one for a collection with requests of its own, after the folders', () => {
        const workspace = workspaceOf([folder('Pagos')], []);
        const groups = groupsOfWorkspace(
            {
                ...workspace,
                collections: workspace.collections.map((each, index) => ({
                    ...each,
                    settings: { ...SETTINGS, description: `Lo de C${String(index)}.` },
                    items: [ITEM],
                })),
            },
            () => null,
        );

        expect(groups.map(({ description, path }) => [path, description])).toEqual([
            [['Pagos'], undefined],
            [['C0'], 'Lo de C0.'],
            [['C1'], 'Lo de C1.'],
        ]);
    });

    it('join what two collections of one name say, and never repeat what the document says', () => {
        const one = { name: 'API', folders: [], items: [ITEM] };
        const said = (description: string) => ({ ...one, settings: { ...SETTINGS, description } });
        const groups = groupsOfWorkspace(
            {
                ...workspaceOf(),
                description: 'Del documento.',
                collections: [said('Uno.'), said('Dos.'), said('Del documento.'), said('')],
            },
            () => null,
        );

        expect(groups.map(({ description, path }) => [path, description])).toEqual([
            [['API'], 'Uno.\n\nDos.'],
        ]);
    });
});
