import { itemResource } from '@mandor/collections';
import { EMPTY_UI_SESSION, ROOT_GROUP_ID, success, type UiSession } from '@mandor/ipc';
import { switchOriginTo } from '@mandor/repos';
import { REQUEST_ITEM_KIND } from '@mandor/schema';
import { selectTabs, shellStore } from '@mandor/shell';
import { declareTabKindSpec } from '@mandor/shell/testing/tab-kind';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    LOOSE_REQUEST_TAB_KIND,
    looseResource,
    looseTabId,
} from '../../../../src/renderer/features/requests/lib/loose-resource.js';
import { registerLooseRequests } from '../../../../src/renderer/features/requests/lib/loose-requests-session.js';
import { openLooseRequest } from '../../../../src/renderer/features/requests/lib/open-loose-request.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { httpItem } from '../../support/http-item.js';

const RESOURCE = looseResource('Local', 'local', 'a1b2');
const BLANK = httpItem({ name: 'New request' });
const EDITED = { ...BLANK, url: 'http://api.test/orders' };

let stop: () => void = () => undefined;

beforeEach(() => {
    requestsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
    stop = registerLooseRequests();
});

afterEach(() => {
    stop();
    requestsStore.getState().reset();
    shellStore.getState().reset();
});

describe('requests saved nowhere across a restart (loose-requests-session)', () => {
    it('lays each one down on the session, under the id of its tab, with its edit', () => {
        openLooseRequest(ROOT_GROUP_ID, REQUEST_ITEM_KIND, 'New request', () => EDITED);

        const [id, carried] = Object.entries(shellStore.getState().tabState)[0] ?? [];

        expect(id).toMatch(/^loose-request-/);
        expect(carried).toMatchObject({ before: { url: '' }, request: { url: EDITED.url } });
    });

    /** Spelling the bag out at every key cost 21 ms and 14 MB for a body of 5 MB. */
    it('reads no body to tell that an edit elsewhere leaves the bag as it was', () => {
        openLooseRequest(ROOT_GROUP_ID, REQUEST_ITEM_KIND, 'New request', () => EDITED);

        const before = shellStore.getState().tabState;
        const spell = vi.spyOn(JSON, 'stringify');

        requestsStore.getState().setRequest(itemResource('Local', 'local', 'pedidos'), EDITED);

        expect(spell).not.toHaveBeenCalled();
        expect(shellStore.getState().tabState).toBe(before);
    });

    it('lays an edit down again, and nothing at all for the same request handed over twice', () => {
        openLooseRequest(ROOT_GROUP_ID, REQUEST_ITEM_KIND, 'New request');

        const resource = Object.keys(requestsStore.getState().requests)[0] ?? '';
        const request = requestsStore.getState().requests[resource] ?? BLANK;
        const first = shellStore.getState().tabState;

        requestsStore.getState().setRequest(resource, request);

        expect(shellStore.getState().tabState).toBe(first);

        requestsStore.getState().setRequest(resource, { ...request, url: 'http://api.test/b' });

        expect(Object.values(shellStore.getState().tabState)[0]).toMatchObject({
            request: { url: 'http://api.test/b' },
        });
    });

    it('lets one go from the session once its tab let it go', () => {
        openLooseRequest(ROOT_GROUP_ID, REQUEST_ITEM_KIND, 'New request');

        const resource = Object.keys(requestsStore.getState().requests)[0] ?? '';

        requestsStore.getState().forget(resource);

        expect(shellStore.getState().tabState).toEqual({});
    });

    it('brings each one back as it was left when a session lands, the edit still unsaved', () => {
        shellStore.setState({
            tabState: {
                [looseTabId('a1b2')]: { before: BLANK, request: EDITED, resource: RESOURCE },
                other: { something: 'else' },
            },
        });

        expect(requestsStore.getState().requests[RESOURCE]?.url).toBe(EDITED.url);
        expect(requestsStore.getState().pendings[RESOURCE]?.before?.url).toBe('');
    });

    it('brings back one never edited with nothing to save', () => {
        shellStore.setState({
            tabState: {
                [looseTabId('a1b2')]: { before: null, request: BLANK, resource: RESOURCE },
            },
        });

        expect(requestsStore.getState().requests[RESOURCE]?.name).toBe('New request');
        expect(requestsStore.getState().pendings[RESOURCE]).toBeUndefined();
    });

    it('brings back as a GraphQL request one an older release laid down with a GraphQL body', () => {
        const old = {
            ...BLANK,
            method: 'POST',
            url: 'http://api.test/graphql',
            body: { type: 'graphql', query: '{ a }', variables: '', operationName: 'A' },
        };

        shellStore.setState({
            tabState: {
                [looseTabId('a1b2')]: { before: null, request: old, resource: RESOURCE },
            },
        });

        expect(requestsStore.getState().requests[RESOURCE]).toMatchObject({
            kind: 'graphql',
            url: 'http://api.test/graphql',
            graphql: { query: '{ a }', operationName: 'A' },
        });
    });

    it('leaves alone one the window already holds', () => {
        requestsStore.getState().setRequest(RESOURCE, { ...BLANK, name: 'Mine' });
        shellStore.setState({
            tabState: {
                [looseTabId('a1b2')]: { before: null, request: BLANK, resource: RESOURCE },
            },
        });

        expect(requestsStore.getState().requests[RESOURCE]?.name).toBe('Mine');
    });
});

/** A session main keeps from one window to the next. */
function keepSession(): void {
    let session: UiSession = EMPTY_UI_SESSION;

    vi.spyOn(window.mandor.session, 'save').mockImplementation((request) => {
        session = request.session;

        return Promise.resolve(success({}));
    });
    vi.spyOn(window.mandor.session, 'load').mockImplementation(() =>
        Promise.resolve(success(session)),
    );
}

/** The window closes and another one opens on the session main kept. */
async function restart(): Promise<void> {
    await shellStore.getState().flushSession();
    stop();
    requestsStore.getState().reset();
    shellStore.getState().reset();
    stop = registerLooseRequests();
    await shellStore.getState().loadSession('local');
}

describe('requests saved nowhere and the workspace of the window', () => {
    it('keeps one, with its edit, through a change of workspace and a restart made elsewhere', async () => {
        keepSession();

        const unregister = declareTabKindSpec({
            closable: true,
            icon: 'connection',
            id: LOOSE_REQUEST_TAB_KIND,
            title: () => 'Request',
        });

        await shellStore.getState().loadSession('local');
        shellStore.getState().setActiveWorkspace('local');
        openLooseRequest(ROOT_GROUP_ID, REQUEST_ITEM_KIND, 'New request', () => EDITED);

        const opened = selectTabs(shellStore.getState());
        const resource = opened[0]?.resource ?? '';

        shellStore.getState().setActiveWorkspace('billing');

        expect(selectTabs(shellStore.getState())).toEqual([]);

        await restart();
        shellStore.getState().setActiveWorkspace('local');

        expect(selectTabs(shellStore.getState())).toEqual(opened);
        expect(requestsStore.getState().requests[resource]?.url).toBe(EDITED.url);
        expect(requestsStore.getState().pendings[resource]?.before?.url).toBe('');

        unregister();
        vi.restoreAllMocks();
    });
});

/**
 * Dropping the state of the origin being left empties the bag, which schedules a save of the
 * window as it was. Main writes a save into whatever origin is open when it arrives.
 */
describe('switching origin with a request saved nowhere open', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it.each([
        ['shorter', 30],
        ['longer', 600],
    ])(
        'saves nothing of it after leaving, with an opening %s than the pause',
        async (_, opening) => {
            const saved: { into: string; session: UiSession }[] = [];
            let open = 'local';

            vi.spyOn(window.mandor.session, 'save').mockImplementation(({ session }) => {
                saved.push({ into: open, session });

                return Promise.resolve(success({}));
            });
            vi.spyOn(window.mandor.session, 'load').mockResolvedValue(success(EMPTY_UI_SESSION));
            vi.spyOn(window.mandor.origin, 'switch').mockImplementation(async ({ id }) => {
                // timing-policy: how long the origin takes to open is the case tested, on a faked clock.
                await new Promise((done) => setTimeout(done, opening));
                open = id;

                return success({ repo: null, workspaces: [] });
            });

            openLooseRequest(ROOT_GROUP_ID, REQUEST_ITEM_KIND, 'New request', () => EDITED);

            const switching = switchOriginTo('team', {
                adopt: async (id) => {
                    await shellStore.getState().loadSession(id);
                },
            });

            await vi.advanceTimersByTimeAsync(1000);
            await switching;

            expect(saved.map((save) => save.into)).toEqual(['local']);
            expect(Object.values(saved[0]?.session.tabState ?? {})).toMatchObject([
                { request: { url: EDITED.url } },
            ]);
        },
    );
});
