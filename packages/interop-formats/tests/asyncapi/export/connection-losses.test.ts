import { type WorkspaceData, workspaceOutline } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { asyncapiFormat } from '../../../src/asyncapi/asyncapi-format.js';

const SECRET = 'sk-live-1234';

const DATA: WorkspaceData = {
    name: 'Pasarela',
    connections: [
        {
            id: 'c',
            name: 'Feed',
            transport: 'websocket',
            url: 'wss://a.test',
            headers: [],
            environmentId: null,
            auth: { type: 'bearer', token: SECRET },
            retry: { attempts: 3 },
        },
    ],
    environments: [],
    globals: [],
    docs: [],
    collections: [],
};

describe('what AsyncAPI says it loses of a connection', () => {
    it('names the credentials and how it connects, and never a value', () => {
        const outline = workspaceOutline(DATA, asyncapiFormat.unwritten, asyncapiFormat.unkept);
        const node = outline.find(({ kind }) => kind === 'connection');

        expect(node?.unkept).toEqual([
            'connectionAsServer',
            'connectionCredentialsDropped',
            'connectionDialingDropped',
        ]);
        expect(JSON.stringify(outline)).not.toContain(SECRET);
    });
});
