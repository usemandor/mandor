import { type Connection, type ConcreteAuth, createConnection } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { authsOfWorkspace, connectionAuthOf } from '../../src/workspace/auths-of-workspace.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';

const BEARER: ConcreteAuth = { type: 'bearer', token: '{{token}}' };
const BASIC: ConcreteAuth = { type: 'basic', username: 'u', password: 'p' };

function connection(auth?: Connection['auth']): Connection {
    const feed = createConnection({ id: 'feed', name: 'Feed', url: 'ws://a.test' });

    return { ...feed, ...(auth === undefined ? {} : { auth }) };
}

function workspace(parts: Partial<WorkspaceData> = {}): WorkspaceData {
    return {
        name: 'Tienda',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: [],
        ...parts,
    };
}

describe('the auths a document of a workspace names', () => {
    it('gives a connection its own auth, or the one of the workspace when it inherits', () => {
        expect(connectionAuthOf(connection(BASIC), { auth: BEARER })).toEqual(BASIC);
        expect(connectionAuthOf(connection({ inherit: true }), { auth: BEARER })).toEqual(BEARER);
        expect(connectionAuthOf(connection(), {})).toBeUndefined();
    });

    it('names what each connection dials with, and no level when nothing sends a request', () => {
        const data = workspace({ auth: BEARER, connections: [connection(BASIC), connection()] });

        expect(authsOfWorkspace(data, [])).toEqual([BASIC, BEARER]);
        expect(authsOfWorkspace(workspace({ auth: BEARER }), [])).toEqual([]);
    });

    it('reads the levels of the requests from the workspace down to each request', () => {
        const items = [
            {
                kind: 'request' as const,
                name: 'uno',
                tags: [],
                body: { method: 'GET', url: 'http://a.test', auth: BASIC },
            },
        ];
        const data = workspace({
            auth: BEARER,
            collections: [
                { name: 'API', settings: { variables: [], headers: [] }, folders: [], items },
            ],
        });

        expect(authsOfWorkspace(data, items)).toEqual([BEARER, BASIC]);
    });
});
