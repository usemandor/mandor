import { describe, expect, it } from 'vitest';

import { groupsOfWorkspace } from '../../src/workspace/groups-of-workspace.js';
import type { WorkspaceData, WorkspaceFolderNode } from '../../src/workspace/workspace-data.js';

const SETTINGS = { variables: [], headers: [] };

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
});
