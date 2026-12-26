import { describe, expect, it } from 'vitest';

import { selectWorkspaceData } from '../../src/workspace/select-workspace-data.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';

const DATA: WorkspaceData = {
    name: 'Pasarela',
    connections: [
        {
            id: 'produccion',
            name: 'Produccion',
            transport: 'websocket',
            url: 'wss://{{host}}',
            headers: [],
            environmentId: 'staging',
        },
    ],
    environments: [{ id: 'staging', name: 'Staging', variables: [] }],
    globals: [],
    docs: [],
    collections: [],
};

const CHOSEN = new Set(['connection/produccion']);

describe('the environments a chosen connection is read against', () => {
    it('come along when they are not chosen, and are not among those that leave', () => {
        const behind = { environments: [], connectionEnvironments: DATA.environments };

        expect(selectWorkspaceData(DATA, CHOSEN, 'workspace')).toMatchObject(behind);
        expect(selectWorkspaceData(DATA, CHOSEN, 'collection', ['connection'])).toMatchObject(
            behind,
        );
    });

    it('stay when the format takes no connection beside a collection', () => {
        expect(selectWorkspaceData(DATA, CHOSEN, 'collection')).toMatchObject({
            connections: [],
            connectionEnvironments: [],
        });
    });

    it('keeps which one the workspace takes by default in a collection export', () => {
        const data = { ...DATA, defaultEnvironment: 'staging' };

        expect(selectWorkspaceData(data, CHOSEN, 'collection', ['connection'])).toMatchObject({
            defaultEnvironment: 'staging',
        });
    });
});
