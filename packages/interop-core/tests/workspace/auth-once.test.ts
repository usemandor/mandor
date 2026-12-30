import { describe, expect, it } from 'vitest';

import { withAuthOnce } from '../../src/workspace/auth-once.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';
import { workspaceOutline } from '../../src/workspace/workspace-outline.js';

const SETTINGS = { variables: [], headers: [] };

const BEARER = { type: 'bearer' as const, token: '{{t}}' };

const UNKEPT = {
    collection: { auth: 'authInEachOperation' as const },
    folder: { auth: 'authInEachOperation' as const },
    authOnce: 'authOnceInDocument' as const,
};

function request(name: string, auth?: Record<string, unknown>) {
    return { kind: 'request', name, tags: [], body: { method: 'GET', ...(auth && { auth }) } };
}

/** A collection with auth, a folder under it and the requests given. */
function workspace(...auths: (Record<string, unknown> | undefined)[]): WorkspaceData {
    return {
        name: 'W',
        connections: [],
        environments: [],
        docs: [],
        globals: [],
        collections: [
            {
                name: 'C',
                settings: { ...SETTINGS, auth: BEARER },
                items: [request('top')],
                folders: [
                    {
                        name: 'f',
                        settings: SETTINGS,
                        folders: [],
                        items: auths.map((auth, index) => request(String(index), auth)),
                    },
                ],
            },
        ],
    };
}

describe('what a level says of its auth', () => {
    it('is written once when every request that asks for one asks for the same', () => {
        const said = withAuthOnce(workspace(undefined, { type: 'none' }), UNKEPT);

        expect([said.collection.auth, said.folder.auth]).toEqual([
            'authOnceInDocument',
            'authOnceInDocument',
        ]);
    });

    it('is told so by the tree the export offers', () => {
        const [collection] = workspaceOutline(workspace(), {}, UNKEPT);

        expect(collection?.unkept).toContain('authOnceInDocument');
        expect(collection?.unkept).not.toContain('authInEachOperation');
    });

    it('is written in each operation when one asks for another', () => {
        const data = workspace({ type: 'basic', username: 'a', password: 'b' });

        expect(withAuthOnce(data, UNKEPT)).toBe(UNKEPT);
    });

    it('is written once for a collection that took the auth of the workspace, whatever else asks', () => {
        const data = workspace({ type: 'basic', username: 'a', password: 'b' });
        const said = withAuthOnce({ ...data, authMovedDown: true }, UNKEPT);

        expect([said.collection.auth, said.folder.auth]).toEqual([
            'authOnceInDocument',
            'authInEachOperation',
        ]);
    });

    it('stays as said for a format that cannot write it once', () => {
        const each = { collection: UNKEPT.collection, folder: UNKEPT.folder };

        expect(withAuthOnce(workspace(), each)).toBe(each);
    });
});
