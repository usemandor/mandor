import { EMPTY_UI_SESSION, ROOT_GROUP_ID, success, type UiSession } from '@mandor/ipc';
import { selectTabs, shellStore } from '@mandor/shell';
import { declareTabKindSpec } from '@mandor/shell/testing/tab-kind';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { composerEventsStore } from '../../../src/renderer/events/composer-events-store.js';
import { registerComposerDrafts } from '../../../src/renderer/events/composer-drafts.js';

const DRAFT = {
    dirty: true,
    event: '',
    eventName: 'Pedido creado',
    eventResource: 'mandor://local/events/item/message/saludo',
    payload: '{ "borrador": true }',
    payloadType: 'json' as const,
    schema: '',
};

let stop: () => void = () => undefined;
let unregister: () => void = () => undefined;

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
    composerEventsStore.getState().reset();
    shellStore.getState().reset();
    stop = registerComposerDrafts();
    await shellStore.getState().loadSession('local');
}

beforeEach(() => {
    shellStore.getState().reset();
    composerEventsStore.getState().reset();
    keepSession();
    unregister = declareTabKindSpec({
        closable: true,
        icon: 'connection',
        id: 'connection',
        title: () => 'Connection',
    });
    stop = registerComposerDrafts();
});

afterEach(() => {
    stop();
    unregister();
    vi.restoreAllMocks();
});

describe('a composer draft and the workspace of the window', () => {
    it('keeps the draft and its tab through a change of workspace and a restart made elsewhere', async () => {
        await shellStore.getState().loadSession('local');
        shellStore.getState().setActiveWorkspace('events');
        shellStore.getState().openTab(ROOT_GROUP_ID, {
            id: 'alpha',
            kind: 'connection',
            resource: 'mandor://local/events/connection/alpha',
        });
        composerEventsStore.getState().restore('alpha', DRAFT);
        shellStore.getState().setActiveWorkspace('billing');

        expect(selectTabs(shellStore.getState())).toEqual([]);

        await restart();
        shellStore.getState().setActiveWorkspace('events');

        expect(selectTabs(shellStore.getState()).map((tab) => tab.id)).toEqual(['alpha']);
        expect(composerEventsStore.getState().byConnection['alpha']?.payload).toBe(DRAFT.payload);
    });
});
