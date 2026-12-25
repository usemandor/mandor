import { collectionStore } from '@mandor/collections';
import { ROOT_GROUP_ID, success } from '@mandor/ipc';
import { shellStore, tabPreferences, UnsavedChangesDialog } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { closeComposed } from '../../../src/renderer/composer/close-composed.js';
import { mountItem } from '../../../src/renderer/composer/mount-item.js';
import { composerEventsStore } from '../../../src/renderer/events/composer-events-store.js';
import { ConnectionTabKind } from '../../../src/renderer/features/connections/ConnectionTabKind.js';
import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';
import { AppProviders } from '../support/app-providers.js';
import { markComposerSaved } from '../support/mark-composer-saved.js';

function item(name: string) {
    return {
        connectionId: 'alpha',
        name,
        path: name,
        resource: `mandor://local/events/item/${name}`,
        workspaceId: 'events',
    };
}

const SALUDO = item('saludo');
const OTRO = item('otro');

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');
const writeItem = vi.spyOn(asyncBridge.collections, 'writeItem');

function held() {
    return composerEventsStore.getState().byConnection['alpha'];
}

function written() {
    return operationComposerStore.getState().byConnection['alpha'];
}

/** The connection holds Saludo with something typed over it. */
function edited(): void {
    composerEventsStore.getState().select('alpha', {
        event: '',
        eventName: 'saludo',
        eventResource: SALUDO.resource,
        payload: 'hola',
        payloadType: 'text',
        schema: '',
    });
    composerEventsStore.getState().setPayload('alpha', 'hola a todos');
}

/** Does something and lets what it sets off land in the window. */
async function settle(run: () => void): Promise<void> {
    await act(async () => {
        run();
        await Promise.resolve();
    });
}

/** Presses a button of the question, with what it sets off. */
async function press(name: string): Promise<void> {
    await settle(() => {
        fireEvent.click(screen.getByRole('button', { name }));
    });
}

async function mountOver(): Promise<{ done: Promise<void> }> {
    let done = Promise.resolve();

    await settle(() => {
        done = mountItem('message', OTRO, vi.fn());
    });

    return { done };
}

beforeEach(() => {
    shellStore.getState().reset();
    shellStore
        .getState()
        .openTab(ROOT_GROUP_ID, { id: 'alpha', kind: 'connection', resource: 'x' });
    collectionStore
        .getState()
        .setNodes([
            { itemKind: 'message', kind: 'item', name: 'Saludo', path: 'saludo', tags: [] },
        ]);
    composerEventsStore.getState().reset();
    operationComposerStore.getState().reset();
    tabPreferences.setState(tabPreferences.getInitialState());
    readItem
        .mockReset()
        .mockResolvedValue(success({ kind: 'message', name: 'otro', payload: 'adiós' }));
    writeItem.mockReset().mockResolvedValue(success({}));
    render(<UnsavedChangesDialog />, { wrapper: AppProviders });
});

afterEach(() => {
    cleanup();
    tabPreferences.setState(tabPreferences.getInitialState());
});

describe('what a connection holds when something else would take its place', () => {
    it('asks by the name of the item, and saves it before mounting the other', async () => {
        edited();

        const { done } = await mountOver();

        expect(screen.getByText('Save the changes to “Saludo”?')).toBeVisible();
        expect(held()?.eventResource).toBe(SALUDO.resource);

        await press('Save');
        await act(() => done);

        expect(writeItem).toHaveBeenCalledWith(expect.objectContaining({ path: 'saludo' }));
        expect(held()?.eventResource).toBe(OTRO.resource);
    });

    it('mounts the other unsaved when told not to save', async () => {
        edited();

        const { done } = await mountOver();

        await press("Don't save");
        await act(() => done);

        expect(writeItem).not.toHaveBeenCalled();
        expect(held()?.eventResource).toBe(OTRO.resource);
    });

    it.each([['cancelled'], ['refused by the disk']])(
        'keeps the draft when the question is %s',
        async (how) => {
            writeItem.mockResolvedValue({
                error: { code: 'fs-write', message: 'full' },
                ok: false,
            });
            edited();

            const { done } = await mountOver();

            await press(how === 'cancelled' ? 'Cancel' : 'Save');
            await act(() => done);

            expect(held()?.payload).toBe('hola a todos');
        },
    );

    it('asks nothing with the question turned off', async () => {
        tabPreferences.setState({ askUnsaved: false });
        edited();

        const { done } = await mountOver();

        await act(() => done);

        expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
        expect(held()?.eventResource).toBe(OTRO.resource);
    });

    it('asks again for what was typed while the other was being read', async () => {
        type Read = Awaited<ReturnType<typeof asyncBridge.collections.readItem>>;
        let answer: (read: Read) => void = () => undefined;

        readItem.mockImplementation(
            () =>
                new Promise<Read>((resolve) => {
                    answer = resolve;
                }),
        );
        edited();
        markComposerSaved(composerEventsStore, 'alpha');

        const { done } = await mountOver();

        await vi.waitFor(() => {
            expect(readItem).toHaveBeenCalled();
        });
        act(() => {
            composerEventsStore.getState().setPayload('alpha', 'tecleado');
        });
        await settle(() => {
            answer(success({ kind: 'message', name: 'otro', payload: 'adiós' }));
        });

        expect(screen.getByText('Save the changes to “Saludo”?')).toBeVisible();

        await press('Cancel');
        await act(() => done);

        expect(held()?.payload).toBe('tecleado');
        expect(held()?.eventResource).toBe(SALUDO.resource);
    });

    it('asks before the message is closed, and closes at once with nothing to lose', async () => {
        edited();
        await settle(() => {
            closeComposed('message', 'alpha');
        });

        expect(held()).toBeDefined();

        await press("Don't save");

        expect(held()).toBeUndefined();

        edited();
        markComposerSaved(composerEventsStore, 'alpha');
        act(() => {
            closeComposed('message', 'alpha');
        });

        expect(held()).toBeUndefined();
    });

    /** Written in the connection, it is in no file: there is no Save to press and lose it. */
    it('offers only to discard or keep an operation written in the connection', async () => {
        operationComposerStore.getState().setGraphql('alpha', { query: '{ a }', variables: '' });
        await settle(() => {
            closeComposed('operation', 'alpha');
        });

        expect(screen.getByText('Discard the operation you wrote?')).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();

        await press('Cancel');

        expect(written()?.graphql.query).toBe('{ a }');

        await settle(() => {
            closeComposed('operation', 'alpha');
        });
        await press('Discard');

        expect(written()).toBeUndefined();
    });

    it('asks by the name of the item, not of the connection, when the tab is closed', async () => {
        render(<ConnectionTabKind />, { wrapper: AppProviders });
        edited();
        await settle(() => {
            void shellStore.getState().requestCloseTab(ROOT_GROUP_ID, 'alpha');
        });

        expect(screen.getByText('Save the changes to “Saludo”?')).toBeVisible();

        await press('Cancel');
    });
});
