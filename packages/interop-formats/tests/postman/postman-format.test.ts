import { describe, expect, it } from 'vitest';

import { postmanFormat } from '../../src/postman/postman-format.js';
import { fixtureText } from './support/fixture.js';

describe('postmanFormat', () => {
    it('is listed as a format that reads and writes JSON, for a collection and for a workspace', () => {
        expect(postmanFormat).toMatchObject({
            id: 'postman',
            label: 'Postman',
            reads: ['json'],
            writes: ['json'],
            scopes: ['collection', 'workspace'],
            input: 'files',
        });
    });

    it('says what a Postman file has no place for', () => {
        expect(Object.keys(postmanFormat.unwritten).sort()).toEqual([
            'connection',
            'doc',
            'grpc',
            'message',
        ]);
    });

    it('says where the auth of a workspace goes, and that it has no place for its name', () => {
        expect(postmanFormat.unkept).toMatchObject({
            workspaceAuth: 'authMovedDown',
            workspaceName: 'workspaceNameDropped',
        });
    });

    it('says what it loses of the rows, the auth, the examples and the GraphQL of a request', () => {
        expect(postmanFormat.unkept.request?.lost).toEqual({
            operationId: 'operationIdDropped',
            summary: 'summaryDropped',
            authCookie: 'authDetailsDropped',
            authPlace: 'authDetailsDropped',
            authPrefix: 'authDetailsDropped',
            cookieSameSite: 'exampleDetailsDropped',
            exampleDescription: 'exampleDetailsDropped',
            exampleSettings: 'exampleDetailsDropped',
            exampleTypeUnsaid: 'exampleTypeAsHeader',
            graphqlSchema: 'graphqlSchemaDropped',
            bodyOptional: 'bodyOptionalDropped',
            lineExplode: 'lineDetailsDropped',
            lineMeta: 'lineDetailsDropped',
            lineRequired: 'lineDetailsDropped',
            operationName: 'operationNameDropped',
        });
    });

    it('does not claim the bounds of the TLS version: Postman says them as the versions it leaves out', () => {
        const kept = postmanFormat.unkept.request?.settingsKept ?? [];

        expect(kept).toContain('tlsCiphers');
        expect(kept).not.toContain('tlsMinVersion');
        expect(kept).not.toContain('tlsMaxVersion');
    });

    it('recognises a collection with its environment, and nothing else', () => {
        const collection = { path: 'c.json', text: fixtureText('collection-v2.1.json') };
        const environment = { path: 'e.json', text: fixtureText('environment.json') };

        expect(postmanFormat.sniff([collection, environment])).toBe(true);
        expect(postmanFormat.sniff([collection, { path: 'x.json', text: '[]' }])).toBe(false);
        expect(postmanFormat.sniff([])).toBe(false);
    });
});
