import { describe, expect, it } from 'vitest';

import { brunoFormat } from '../../src/bruno/bruno-format.js';
import { folderFiles, fixtureText } from './support/fixture.js';

describe('brunoFormat', () => {
    it('is listed as a format that reads a folder and writes YAML, for a collection and for a workspace', () => {
        expect(brunoFormat).toMatchObject({
            id: 'bruno',
            label: 'Bruno',
            reads: ['yml', 'bru', 'json'],
            writes: ['yml'],
            scopes: ['collection', 'workspace'],
            input: 'folder',
        });
    });

    it('says what a Bruno collection has no place for', () => {
        expect(Object.keys(brunoFormat.unwritten).sort()).toEqual([
            'doc',
            'eventStream',
            'graphql',
            'grpcConnection',
            'grpcMessage',
            'mqtt',
            'mqttMessage',
            'operation',
            'socketio',
            'socketioMessage',
            'stomp',
            'stompMessage',
        ]);
    });

    it('says what it loses of a workspace, a connection, a script, a request and a message', () => {
        expect(brunoFormat.unkept).toMatchObject({
            collectionOrder: 'collectionsByName',
            connectionSettings: 'connectionSettingsDropped',
            workspaceAuth: 'authMovedDown',
            workspaceName: 'workspaceNameDropped',
            globals: 'globalsMovedDown',
            disabledScripts: 'disabledScriptsDropped',
            writesScripts: true,
            message: { byName: 'messagesInConnectionOfName', details: 'messageDetailsDropped' },
        });
        expect(brunoFormat.unkept.request?.lost).toEqual({
            operationId: 'operationIdDropped',
            summary: 'summaryDropped',
            authCookie: 'authDetailsDropped',
            authPlace: 'authDetailsDropped',
            authPrefix: 'authDetailsDropped',
            bodyOptional: 'bodyOptionalDropped',
            exampleAuth: 'exampleDetailsDropped',
            exampleCookiesUnsaid: 'exampleCookiesAsHeaders',
            exampleDescription: 'exampleDetailsDropped',
            exampleSettings: 'exampleDetailsDropped',
            exampleTypeUnsaid: 'exampleTypeAsHeader',
            graphqlSchema: 'graphqlSchemaDropped',
            lineExplode: 'lineDetailsDropped',
            lineMeta: 'lineDetailsDropped',
            lineRequired: 'lineDetailsDropped',
            operationName: 'operationNameDropped',
        });
    });

    it('recognises a folder of either layout by its root file, and nothing else', () => {
        expect(brunoFormat.sniff(folderFiles('oc'))).toBe(true);
        expect(brunoFormat.sniff(folderFiles('bru'))).toBe(true);
        expect(brunoFormat.sniff([{ path: 'x.json', text: '[]' }])).toBe(false);
        expect(brunoFormat.sniff([])).toBe(false);
    });

    it('recognises the root file of each layout dropped alone', () => {
        expect(
            brunoFormat.sniff([
                { path: 'opencollection.yml', text: fixtureText('opencollection.yml') },
            ]),
        ).toBe(true);
        expect(brunoFormat.sniff([{ path: 'bruno.json', text: fixtureText('bruno.json') }])).toBe(
            true,
        );
    });

    it('loads its codec on demand', async () => {
        const codec = await brunoFormat.load();

        expect(typeof codec.read).toBe('function');
    });
});
