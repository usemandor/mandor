import type { Connection, ConcreteAuth } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { withAuthMovedDown } from '../../src/workspace/auth-moved-down.js';
import type { WorkspaceData, WorkspaceFolderNode } from '../../src/workspace/workspace-data.js';

const BEARER: ConcreteAuth = { type: 'bearer', token: '{{token}}' };
const BASIC: ConcreteAuth = { type: 'basic', username: 'ana', password: '' };
const NO_AUTH: ConcreteAuth = { type: 'none' };

function collection(auth?: ConcreteAuth): WorkspaceFolderNode {
    return {
        name: 'Tienda',
        settings: { variables: [], headers: [], auth },
        folders: [],
        items: [],
    };
}

function connection(id: string, auth?: Connection['auth']): Connection {
    return {
        id,
        name: id,
        transport: 'websocket',
        url: 'wss://a.example',
        headers: [],
        environmentId: null,
        auth,
    };
}

function workspace(overrides: Partial<WorkspaceData>): WorkspaceData {
    return {
        name: 'Pasarela',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: [],
        ...overrides,
    };
}

describe('the auth of a workspace said by whoever inherits it (withAuthMovedDown)', () => {
    it.each([
        ['one with no auth of its own takes it', undefined, BEARER, true],
        ['one with an auth of its own keeps it', BASIC, BASIC, undefined],
        ['one that asks for none stays with none', NO_AUTH, NO_AUTH, undefined],
    ])('for a collection, %s', (_rule, own, sent, moved) => {
        const cut = withAuthMovedDown(workspace({ auth: BEARER, collections: [collection(own)] }));

        expect(cut.auth).toBeUndefined();
        expect(cut.collections[0]?.settings.auth).toEqual(sent);
        expect(cut.authMovedDown).toBe(moved);
    });

    it('goes into the connections that inherit it, and leaves those with their own', () => {
        const connections = [
            connection('unset'),
            connection('inherits', { inherit: true }),
            connection('none', NO_AUTH),
        ];
        const cut = withAuthMovedDown(workspace({ auth: BEARER, connections }));

        expect(cut.connections.map(({ auth }) => auth)).toEqual([BEARER, BEARER, NO_AUTH]);
    });

    it('asks nothing of everything for several collections, each takes it', () => {
        const cut = withAuthMovedDown(
            workspace({ auth: BEARER, collections: [collection(), collection()] }),
        );

        expect(cut.collections.map(({ settings }) => settings.auth)).toEqual([BEARER, BEARER]);
        expect(cut.authMovedDown).toBeUndefined();
    });

    it('gives none to a collection of messages, which go by their connection', () => {
        const message = { kind: 'message', name: 'alta', tags: [], body: {} };
        const messages = { ...collection(), folders: [{ ...collection(), items: [message] }] };
        const cut = withAuthMovedDown(workspace({ auth: BEARER, collections: [messages] }));

        expect(cut.collections).toEqual([messages]);
        expect(cut.authMovedDown).toBeUndefined();
    });

    it('leaves a workspace with no auth as it is', () => {
        const data = workspace({ collections: [collection()] });

        expect(withAuthMovedDown(data)).toBe(data);
    });
});
