import { createFakeBridge } from '@mandor/ipc/testing';
import { EMPTY_UI_SESSION, ROOT_GROUP_ID, success, type UiSession } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { saveOnClose, selectSection } from '../../src/index.js';
import { createShellStore } from '../../src/shell-store.js';
import { declareTabKindSpec } from '../../src/testing/tab-kind.js';

const ORIGIN = 'local';
const OPEN = 'mandor://demo/events/item/pedido-creado';
const CLOSED = 'mandor://demo/events/item/pedido-cancelado';

const SESSION: UiSession = {
    version: 2,
    activeWorkspaceId: null,
    activeGroupId: ROOT_GROUP_ID,
    grid: {
        kind: 'leaf',
        id: ROOT_GROUP_ID,
        tabs: [{ id: 'alpha', kind: 'item', resource: OPEN }],
        activeTab: 'alpha',
    },
    panels: { ...EMPTY_UI_SESSION.panels },
    sections: { [OPEN]: 'description', [CLOSED]: 'schema' },
};

describe('the section last picked in each kind of strip', () => {
    it('is written with the session and comes back when the origin opens again', async () => {
        const written: UiSession[] = [];
        const first = createShellStore(
            createFakeBridge({
                session: {
                    save: ({ session }: { session: UiSession }) => {
                        written.push(session);

                        return Promise.resolve(success({}));
                    },
                },
            }),
        );

        first.setState({ activeOriginId: ORIGIN });
        first.getState().pickSection({ key: OPEN, kind: 'request', section: 'body' });
        await first.getState().flushSession();

        expect(written.at(-1)?.lastSections).toEqual({ request: 'body' });

        const second = createShellStore(
            createFakeBridge({
                session: {
                    load: () => Promise.resolve(success({ ...SESSION, ...written.at(-1) })),
                },
            }),
        );

        await second.getState().loadSession(ORIGIN);

        expect(second.getState().lastSections).toEqual({ request: 'body' });
    });

    /** It belongs to the origin: letting go of one forgets it, and the next brings its own. */
    it('goes away with the origin', () => {
        const store = createShellStore(createFakeBridge({}));

        store.getState().pickSection({ key: OPEN, kind: 'request', section: 'body' });
        store.getState().closeOrigin();

        expect(store.getState().lastSections).toEqual({});
    });
});

describe('the section each open resource was left on', () => {
    it('travels to the session the window writes when it goes away', () => {
        const written: { session: UiSession }[] = [];
        const store = createShellStore(
            createFakeBridge({
                session: {
                    save: (input: { session: UiSession }) => {
                        written.push(input);

                        return Promise.resolve(success({}));
                    },
                },
            }),
        );

        store.setState({ activeOriginId: ORIGIN });

        const stop = saveOnClose(store);

        store.getState().setSection(OPEN, 'description');
        window.dispatchEvent(new Event('pagehide'));

        expect(written[0]?.session.sections).toEqual({ [OPEN]: 'description' });

        stop();
    });

    it('comes back when the origin opens, only for the resources still open', async () => {
        const unregister = declareTabKindSpec({
            closable: true,
            icon: 'doc',
            id: 'item',
            title: () => 'Pedido creado',
        });
        const store = createShellStore(
            createFakeBridge({ session: { load: () => Promise.resolve(success(SESSION)) } }),
        );

        await store.getState().loadSession(ORIGIN);

        expect(selectSection(store.getState(), OPEN)).toBe('description');
        expect(selectSection(store.getState(), CLOSED)).toBeNull();

        unregister();
    });
});
