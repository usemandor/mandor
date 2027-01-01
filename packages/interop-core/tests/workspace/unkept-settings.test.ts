import type { Connection, Variable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { itemNoteOf } from '../../src/workspace/unkept-of-item.js';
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

const SECRET: Variable = { name: 's', value: '', enabled: true, secret: true };
const PLAIN: Variable = { name: 'p', value: '1', enabled: true, secret: false };
const SOCKET = { id: 'c', name: 'C', transport: 'websocket' } as Connection;
const SCRIPT = { onBeforeRequest: { source: 'a()', enabled: false } };

function connectionNote(connection: Partial<Connection>, rules: UnkeptLevels) {
    const held: WorkspaceData = { ...DATA, connections: [{ ...SOCKET, ...connection }] };

    return workspaceOutline(held, {}, rules).find(({ kind }) => kind === 'connection')?.unkept;
}

describe('what a format with no secret variables says of them', () => {
    const rules: UnkeptLevels = { collection: {}, folder: {}, secretMark: 'secretMarkDropped' };

    it('puts it on the environment and on the settings that hold one marked secret', () => {
        const held: WorkspaceData = {
            ...DATA,
            environments: [
                { id: 'a', name: 'A', variables: [SECRET] },
                { id: 'b', name: 'B', variables: [PLAIN] },
            ],
            globals: [SECRET],
        };

        expect(workspaceOutline(held, {}, rules).map((node) => [node.kind, node.unkept])).toEqual([
            ['settings', ['secretMarkDropped']],
            ['environment', ['secretMarkDropped']],
            ['environment', undefined],
        ]);
        expect(workspaceOutline(held, {}).every((node) => node.unkept === undefined)).toBe(true);
    });

    it('says both when a variable is off and another is secret', () => {
        const both: UnkeptLevels = { ...rules, environments: 'disabledVariablesDropped' };
        const held: WorkspaceData = {
            ...DATA,
            environments: [
                { id: 'a', name: 'A', variables: [SECRET, { ...PLAIN, enabled: false }] },
            ],
        };

        expect(workspaceOutline(held, {}, both).map((node) => node.unkept)).toEqual([
            ['disabledVariablesDropped', 'secretMarkDropped'],
        ]);
    });
});

describe('what a format with no global variables says of them', () => {
    const rules: UnkeptLevels = { collection: {}, folder: {}, globals: 'globalsMovedDown' };

    it('puts it on the settings only when the workspace has globals', () => {
        expect(
            workspaceOutline({ ...DATA, globals: [PLAIN] }, {}, rules).map((node) => node.unkept),
        ).toEqual([['globalsMovedDown']]);
        expect(workspaceOutline(DATA, {}, rules)).toEqual([]);
        expect(
            workspaceOutline({ ...DATA, globals: [PLAIN] }, {}).map((node) => node.unkept),
        ).toEqual([undefined]);
    });
});

describe('what a format that cannot switch a script off says of them', () => {
    const rules: UnkeptLevels = {
        collection: {},
        folder: {},
        writesScripts: true,
        disabledScripts: 'disabledScriptsDropped',
    };
    const level = (scripts: unknown) => ({
        name: 'API',
        settings: { variables: [], headers: [], scripts },
        folders: [],
        items: [],
    });
    const noteOf = (scripts: unknown, unkept: UnkeptLevels) =>
        workspaceOutline(
            { ...DATA, collections: [level(scripts) as WorkspaceData['collections'][number]] },
            {},
            unkept,
        )[0]?.unkept;

    it('tells a level that holds one switched off, and not one that holds none', () => {
        expect(noteOf(SCRIPT, rules)).toEqual(['disabledScriptsDropped']);
        expect(noteOf({ onResponse: { source: 'a()' } }, rules)).toBeUndefined();
        expect(noteOf({ onResponse: undefined, onBeforeRequest: 3 }, rules)).toBeUndefined();
        expect(noteOf(undefined, rules)).toBeUndefined();
        expect(noteOf(SCRIPT, { collection: {}, folder: {}, writesScripts: true })).toBeUndefined();
    });

    it('tells a request that holds one switched off', () => {
        const request = (scripts: unknown) => ({
            kind: 'request',
            name: 'Pide',
            tags: [],
            body: { scripts },
        });

        expect(itemNoteOf(request(SCRIPT), rules)).toEqual({ unkept: ['disabledScriptsDropped'] });
        expect(itemNoteOf(request({ onResponse: { source: 'a()' } }), rules)).toEqual({});
    });

    it('says it carries none, not that they are off, when it writes no script at all', () => {
        expect(noteOf(SCRIPT, { ...rules, writesScripts: false })).toEqual(['scriptsNotCarried']);
    });

    it('leaves the note of the part to the part when the format names one for scripts', () => {
        expect(noteOf(SCRIPT, { ...rules, collection: { scripts: 'scriptsNotCarried' } })).toEqual([
            'scriptsNotCarried',
        ]);
    });
});

describe('what a format says of the settings of a connection', () => {
    const rules: UnkeptLevels = {
        collection: {},
        folder: {},
        connectionSettings: 'connectionSettingsDropped',
    };

    it.each([
        ['autoConnect', { autoConnect: true }],
        ['handshake', { handshake: { timeoutMs: 1000 } }],
        ['keepalive', { keepalive: { enabled: true } }],
        ['retry', { retry: { enabled: true } }],
        ['maximum size', { websocket: { maximumMessageSizeKiB: 8 } }],
        ['certificate', { websocket: { verifyCertificate: false } }],
        ['certificate over MQTT', { mqtt: { verifyCertificate: false } }],
        ['certificate over SSE', { sse: { verifyCertificate: false } }],
        ['maximum size over SSE', { sse: { maximumMessageSizeKiB: 8 } }],
        ['environment', { environmentId: 'prod' }],
    ])('tells a connection that holds its %s', (_name, held) => {
        expect(connectionNote(held, rules)).toEqual(['connectionSettingsDropped']);
        expect(connectionNote(held, { collection: {}, folder: {} })).toBeUndefined();
    });

    it('says nothing of a connection that holds none of them', () => {
        expect(connectionNote({ environmentId: null, websocket: {} }, rules)).toBeUndefined();
    });

    it('tells the details of its rows and its auth by what the format says of each', () => {
        const lost: UnkeptLevels = {
            collection: {},
            folder: {},
            request: {
                schemas: 'schemasDropped',
                lost: { lineMeta: 'lineDetailsDropped', authPlace: 'authDetailsDropped' },
            },
        };
        const line = { key: 'a', value: '1', enabled: true };

        expect(
            connectionNote(
                {
                    headers: [{ ...line, meta: { type: 'string' } }],
                    params: [{ ...line, schema: '{}' }],
                    auth: { type: 'apikey', name: 'k', value: 'v', in: 'subprotocol' },
                },
                lost,
            ),
        ).toEqual(['authDetailsDropped', 'lineDetailsDropped', 'schemasDropped']);
        expect(connectionNote({ headers: [line] }, lost)).toBeUndefined();
    });
});
