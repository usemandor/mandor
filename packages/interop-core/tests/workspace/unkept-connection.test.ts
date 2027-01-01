import type { Connection } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { UnkeptLevels } from '../../src/workspace/unkept-parts.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';
import { workspaceOutline } from '../../src/workspace/workspace-outline.js';

const DATA: WorkspaceData = {
    name: 'Pasarela',
    connections: [],
    environments: [],
    globals: [],
    docs: [],
    collections: [],
};

const SOCKET: Connection = {
    id: 'c',
    name: 'Feed',
    transport: 'websocket',
    url: 'wss://a.test',
    headers: [],
    environmentId: null,
};

const RULES: UnkeptLevels = {
    collection: {},
    folder: {},
    connectionLost: {
        auth: 'connectionAuthDropped',
        credentials: 'connectionCredentialsDropped',
        dialing: 'connectionDialingDropped',
    },
};

/** A sign-in with no client secret and no id yet. */
const PUBLIC_CLIENT = {
    type: 'oauth2-code-pkce',
    authorizationUrl: 'https://a.test/authorize',
    tokenUrl: 'https://a.test/token',
    clientId: '',
} as const;

function lost(connection: Partial<Connection>, held: Partial<WorkspaceData> = {}) {
    const data = { ...DATA, ...held, connections: [{ ...SOCKET, ...connection }] };

    return workspaceOutline(data, {}, RULES).find(({ kind }) => kind !== 'settings')?.unkept;
}

describe('what a connection loses in a format that writes it as an address', () => {
    it('says nothing of one that holds neither credentials nor how it dials', () => {
        expect(lost({})).toBeUndefined();
        expect(lost({ auth: { type: 'none' } })).toBeUndefined();
        expect(lost({ auth: { type: 'bearer', token: '' } })).toBeUndefined();
        expect(lost({ auth: { inherit: true } })).toBeUndefined();
        expect(lost({ auth: PUBLIC_CLIENT })).toBeUndefined();
        expect(
            lost({ autoConnect: false, retry: {}, keepalive: {}, handshake: {} }),
        ).toBeUndefined();
        expect(lost({ websocket: { maximumMessageSizeKiB: 64 }, socketio: {} })).toBeUndefined();
    });

    it.each<[string, Partial<Connection>]>([
        ['basic', { auth: { type: 'basic', username: 'ana', password: '' } }],
        ['bearer', { auth: { type: 'bearer', token: '{{token}}' } }],
        ['api key', { auth: { type: 'apikey', name: 'x-key', value: 'k', in: 'header' } }],
        ['handshake value', { socketio: { auth: { token: 'abc' } } }],
        ['handshake value off', { socketio: { disabledAuth: { token: 'abc' } } }],
    ])('says the credentials of %s do not leave', (_, connection) => {
        expect(lost(connection)).toEqual(['connectionCredentialsDropped']);
    });

    it('says the credentials a connection takes from its workspace', () => {
        const auth = { type: 'digest', username: '', password: 'p' } as const;

        expect(lost({}, { auth })).toEqual(['connectionCredentialsDropped']);
        expect(lost({ auth: { type: 'none' } }, { auth })).toBeUndefined();
    });

    it('keeps a handshake value that only names a variable', () => {
        expect(lost({ socketio: { auth: { token: '{{token}}', empty: '' } } })).toBeUndefined();
    });

    it.each<[string, Partial<Connection>]>([
        ['an AWS signature', { auth: { type: 'awsv4', accessKeyId: '', secretAccessKey: '' } }],
        [
            'a key in a subprotocol',
            { auth: { type: 'apikey', name: 'k', value: 'v', in: 'subprotocol' } },
        ],
    ])('says %s leaves no auth at all', (_, connection) => {
        expect(lost(connection)).toEqual(['connectionAuthDropped']);
    });

    it.each<[string, Partial<Connection>]>([
        ['it opens with the window', { autoConnect: true }],
        ['its handshake waits', { handshake: { timeoutMs: 10 } }],
        ['it keeps alive', { keepalive: { enabled: true } }],
        ['it reconnects', { retry: { attempts: 1 } }],
        ['it skips the certificate', { websocket: { verifyCertificate: false } }],
        ['Socket.IO skips the certificate', { socketio: { verifyCertificate: false } }],
    ])('says how it dials does not leave when %s', (_, connection) => {
        expect(lost(connection)).toEqual(['connectionDialingDropped']);
    });

    it('says nothing of a format that keeps it all', () => {
        const data = { ...DATA, connections: [{ ...SOCKET, autoConnect: true }] };

        expect(workspaceOutline(data, {})[0]?.unkept).toBeUndefined();
    });
});
