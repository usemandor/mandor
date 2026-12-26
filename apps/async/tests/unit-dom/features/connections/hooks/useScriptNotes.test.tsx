import { envStore } from '@mandor/env';
import { ROOT_GROUP_ID, type WsScriptNote } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import { consoleStore, shellStore } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { activityStore } from '../../../../../src/renderer/activity/activity-store.js';
import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { useScriptNotes } from '../../../../../src/renderer/features/connections/hooks/useScriptNotes.js';
import { dialedTargetOf } from '../../../../../src/renderer/features/connections/lib/dialed-target.js';
import { AppProviders } from '../../../support/app-providers.js';
import { scriptNoteOf } from '../../../support/activity-entries.js';
import { fakeConnection } from '../support/fake-connections.js';

const fakeBridge = asyncBridge as FakeBridge;
const RESOURCE = 'mandor://demo/events/connection/alpha';
const SET = [{ name: 'ticket', preview: 'abc' }];

function connect(environmentId: string | null): void {
    connectionsStore.getState().upsertConnection({
        id: 'alpha',
        name: 'Gateway',
        transport: 'websocket',
        url: 'wss://example.test/socket',
        headers: [],
        environmentId,
    });
}

function hear(): { say: (note: WsScriptNote) => void; unmount: () => void } {
    const { unmount } = renderHook(
        () => {
            useScriptNotes();
        },
        { wrapper: AppProviders },
    );

    return {
        say: (note) => {
            act(() => {
                fakeBridge.emitScriptNote(note);
            });
        },
        unmount,
    };
}

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'demo', activeWorkspaceId: 'events' });
    shellStore
        .getState()
        .openTab(ROOT_GROUP_ID, { id: 'alpha', kind: 'connection', resource: RESOURCE });
    activityStore.getState().reset();
    envStore.getState().reset();
    consoleStore.getState().clear();
    connect('prod');
});

afterEach(() => {
    cleanup();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
});

describe('what the window hears of the scripts of a connection', () => {
    it('marks the timeline of the open connection with the note', () => {
        hear().say(scriptNoteOf({ logs: [{ level: 'log', text: 'hi' }] }));

        expect(activityStore.getState().entries[RESOURCE]?.[0]).toMatchObject({
            kind: 'connection-script',
            detail: { event: 'onBeforeConnect' },
        });
    });

    it('writes nothing on the timeline for a note that says nothing', () => {
        hear().say(scriptNoteOf());

        expect(activityStore.getState().entries[RESOURCE]).toBeUndefined();
        expect(consoleStore.getState().entries).toEqual([]);
    });

    it('writes what the scripts said to the console, under the connection and the moment', () => {
        hear().say(
            scriptNoteOf({
                event: 'onConnect',
                logs: [
                    { level: 'log', text: 'hi' },
                    { level: 'warn', notice: 'no-reconnect' },
                ],
            }),
        );

        const entries = consoleStore.getState().entries;

        expect(entries.map((entry) => entry.source)).toEqual([
            'Gateway · On connect',
            'Gateway · On connect',
        ]);
        expect(entries.map((entry) => entry.text)).toEqual([
            'hi',
            'A script ran before this connection opened: it does not reconnect on its own.',
        ]);
    });

    it('writes the notes of one moment one after the other', () => {
        const notes = hear();

        notes.say(scriptNoteOf({ event: 'onMessage', at: 1, logs: [{ level: 'log', text: 'a' }] }));
        notes.say(scriptNoteOf({ event: 'onMessage', at: 2, logs: [{ level: 'log', text: 'b' }] }));

        expect(consoleStore.getState().entries.map((entry) => entry.text)).toEqual(['a', 'b']);
    });

    it('shows what the scripts set in the environment the connection resolves against', () => {
        hear().say(scriptNoteOf({ variables: SET }));

        expect(envStore.getState().scriptVariables).toEqual({ events: { prod: SET } });
    });

    /** The values of an open socket stay where it was dialed, though the window moved since. */
    it('shows them in the environment the open socket was dialed with', () => {
        const connection = fakeConnection('alpha', 'Gateway');

        connect(null);
        connectionsStore.getState().setDialed('alpha', dialedTargetOf(connection, 'qa'));
        envStore.setState({ activeEnvironmentIds: { events: 'prod' } });
        hear().say(scriptNoteOf({ variables: SET }));

        expect(envStore.getState().scriptVariables).toEqual({ events: { qa: SET } });
    });

    /** With none chosen the default of the workspace rules, and main keeps the values there. */
    it('shows them in the default of the workspace for a connection that chose none', () => {
        connect(null);
        hear().say(scriptNoteOf({ variables: SET }));
        envStore.setState({ defaultEnvironmentIds: { events: 'prod' } });
        hear().say(scriptNoteOf({ variables: SET }));

        expect(envStore.getState().scriptVariables).toEqual({ events: { '': SET, prod: SET } });
    });

    it('marks the timeline yet writes no console for a connection the window does not know', () => {
        connectionsStore.getState().reset();
        hear().say(scriptNoteOf({ logs: [{ level: 'log', text: 'hi' }] }));

        expect(activityStore.getState().entries[RESOURCE]).toHaveLength(1);
        expect(consoleStore.getState().entries).toEqual([]);
    });

    it('stops hearing when the window lets go of it', () => {
        const notes = hear();

        notes.unmount();
        act(() => {
            fakeBridge.emitScriptNote(scriptNoteOf({ logs: [{ level: 'log', text: 'hi' }] }));
        });

        expect(consoleStore.getState().entries).toEqual([]);
    });
});
