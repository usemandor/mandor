import { EMPTY_UI_SESSION, ROOT_GROUP_ID, success, type UiSession } from '@mandor/ipc';
import { createLocalOrigin, createOrigin, type Connection } from '@mandor/schema';
import { selectTabs, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { activityStore } from '../../../src/renderer/activity/activity-store.js';
import { selectActivityFor } from '../../../src/renderer/activity/select-activity-for.js';
import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { registerComposerDrafts } from '../../../src/renderer/events/composer-drafts.js';
import { composerEventsStore } from '../../../src/renderer/events/composer-events-store.js';
import { connectionsStore } from '../../../src/renderer/features/connections/index.js';

// The orchestration is of the repos package and reaches main through the same window bridge
// this file spies on, so nothing of it is doubled here: what is asserted is the order.

const ECHO_RESOURCE = 'mandor://local/payments/connection/echo';

const LOCAL = createLocalOrigin('Local');
const TEAM = createOrigin({
    id: 'equipo',
    name: 'Equipo',
    url: 'https://github.com/equipo/api.git',
});

const events: string[] = [];
let releasedAtSwitch = false;

function connection(id: string): Connection {
    return {
        id,
        name: id,
        transport: 'websocket',
        url: `wss://example.test/${id}`,
        headers: [],
        environmentId: null,
    };
}

function seedLiveConnection(): void {
    connectionsStore.getState().setConnections([connection('echo')]);
    connectionsStore.getState().setConnectionState('echo', 'open');
    activityStore.getState().appendActivity(ECHO_RESOURCE, [
        {
            at: 1,
            bytes: 4,
            detail: { direction: 'in', data: 'hola', at: 1, environmentId: null },
            kind: 'connection-message',
        },
    ]);
}

beforeEach(async () => {
    activityStore.getState().reset();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([LOCAL, TEAM]);

    vi.spyOn(window.mandor.session, 'save').mockImplementation(() => {
        events.push('session.save');

        return Promise.resolve(success({}));
    });
    vi.spyOn(window.mandor.session, 'load').mockImplementation(() => {
        events.push('session.load');

        return Promise.resolve(success(EMPTY_UI_SESSION));
    });
    vi.spyOn(window.mandor.origin, 'switch').mockImplementation(() => {
        events.push('origin.switch');
        releasedAtSwitch =
            shellStore.getState().activeOriginId === null &&
            Object.keys(connectionsStore.getState().states).length === 0;

        return Promise.resolve(success({ repo: null, workspaces: [] }));
    });
    vi.spyOn(asyncBridge.ws, 'close').mockImplementation(() => {
        events.push('ws.close');

        return Promise.resolve(success({}));
    });

    await shellStore.getState().loadSession(LOCAL.id);
    events.length = 0;
    releasedAtSwitch = false;
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('switching origin', () => {
    it('closes the sockets, saves the session, releases the state and only then opens the other origin', async () => {
        const { switchAsyncOriginTo } = await import('../../../src/renderer/app/switch-origin.js');

        seedLiveConnection();
        await switchAsyncOriginTo(TEAM.id);

        expect(events).toEqual(['ws.close', 'session.save', 'origin.switch', 'session.load']);
        expect(asyncBridge.ws.close).toHaveBeenCalledWith({ connectionId: 'echo' });
        expect(releasedAtSwitch).toBe(true);
        expect(shellStore.getState().activeOriginId).toBe(TEAM.id);
    });

    /** Between two attempts there is no socket, but there is a timer that would dial one. */
    it('closes a connection waiting to retry, so it never dials from the other origin', async () => {
        const { switchAsyncOriginTo } = await import('../../../src/renderer/app/switch-origin.js');

        seedLiveConnection();
        connectionsStore.getState().setConnectionState('echo', 'reconnecting');
        await switchAsyncOriginTo(TEAM.id);

        expect(asyncBridge.ws.close).toHaveBeenCalledWith({ connectionId: 'echo' });
    });

    it('goes back to where it was if the other origin refuses to open', async () => {
        const { switchAsyncOriginTo } = await import('../../../src/renderer/app/switch-origin.js');

        vi.spyOn(window.mandor.origin, 'switch').mockImplementation(({ id }) => {
            events.push(`origin.switch ${id}`);

            return Promise.resolve(
                id === TEAM.id
                    ? { ok: false, error: { code: 'origin-unreachable', message: 'no contesta' } }
                    : success({ repo: null, workspaces: [] }),
            );
        });

        await switchAsyncOriginTo(TEAM.id);

        expect(shellStore.getState().activeOriginId).toBe(LOCAL.id);
        // Main may have followed the one that refused, so it is asked for the one left again.
        expect(events).toEqual([
            'session.save',
            `origin.switch ${TEAM.id}`,
            `origin.switch ${LOCAL.id}`,
            'session.load',
        ]);
    });

    it('leaves subscriptions, tabs and buffers where they started after ten round trips', async () => {
        const { switchAsyncOriginTo } = await import('../../../src/renderer/app/switch-origin.js');

        const onState = vi.spyOn(asyncBridge.ws, 'onState');
        const onActivity = vi.spyOn(asyncBridge.ws, 'onActivity');

        seedLiveConnection();

        for (let round = 0; round < 10; round += 1) {
            await switchAsyncOriginTo(TEAM.id);
            await switchAsyncOriginTo(LOCAL.id);
        }

        expect(shellStore.getState().activeOriginId).toBe(LOCAL.id);
        expect(selectTabs(shellStore.getState()).map((tab) => tab.id)).toEqual([]);
        expect(connectionsStore.getState().connections).toEqual([]);
        expect(connectionsStore.getState().states).toEqual({});
        expect(selectActivityFor(ECHO_RESOURCE)(activityStore.getState())).toEqual([]);
        expect(connectionsStore.getState().faults).toEqual({});
        expect(onState).not.toHaveBeenCalled();
        expect(onActivity).not.toHaveBeenCalled();
    });
});

/**
 * Dropping the composers of the origin being left lays an empty bag, which schedules a save of
 * the window as it was. Main writes a save into whatever origin is open when it arrives.
 */
describe('switching origin with a draft in a composer', () => {
    const DRAFT = {
        dirty: true,
        event: '',
        eventName: 'saludo',
        eventResource: 'mandor://local/events/item/message/saludo',
        payload: 'hola',
        payloadType: 'json' as const,
        schema: '',
    };

    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it.each([
        ['shorter', 30],
        ['longer', 600],
    ])(
        'saves nothing of it after leaving, with an opening %s than the pause',
        async (_, opening) => {
            const { switchAsyncOriginTo } =
                await import('../../../src/renderer/app/switch-origin.js');
            const saved: { into: string; session: UiSession }[] = [];
            let open = LOCAL.id;

            vi.spyOn(window.mandor.session, 'save').mockImplementation(({ session }) => {
                saved.push({ into: open, session });

                return Promise.resolve(success({}));
            });
            vi.spyOn(window.mandor.origin, 'switch').mockImplementation(async ({ id }) => {
                // timing-policy: how long the origin takes to open is the case tested, on a faked clock.
                await new Promise((done) => setTimeout(done, opening));
                open = id;

                return success({ repo: null, workspaces: [] });
            });

            const stop = registerComposerDrafts();

            shellStore.getState().openTab(ROOT_GROUP_ID, {
                id: 'echo',
                kind: 'connection',
                resource: ECHO_RESOURCE,
            });
            composerEventsStore.getState().restore('echo', DRAFT);
            saved.length = 0;

            const switching = switchAsyncOriginTo(TEAM.id);

            await vi.advanceTimersByTimeAsync(1000);
            await switching;
            stop();

            expect(saved.map((save) => save.into)).toEqual([LOCAL.id]);
            expect(saved[0]?.session.tabState).toMatchObject({ echo: { payload: 'hola' } });
        },
    );
});
