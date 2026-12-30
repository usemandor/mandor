import { success } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { bridge, shellStore } from '@mandor/shell';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { collectionStore, CollectionSidebar, WorkspaceCollection } from '../src/index.js';

import { AppProviders } from './support/app-providers.js';
import { openAlready } from './support/open-folders.js';
import { declareRequestWithExamples, exampleSpies } from './support/login-with-examples.js';

/** A request with one example of its own and one that calls a shared response. */
const TREE: CollectionNode[] = [
    {
        kind: 'collection',
        name: 'Acceso',
        path: 'acceso',
        children: [
            {
                kind: 'item',
                itemKind: 'request',
                name: 'Login',
                path: 'acceso/login',
                mark: 'POST',
                examples: [
                    { key: 'Creado', name: 'Creado', mark: '201' },
                    { key: 'Denied', name: 'Denied', mark: '401', shared: true },
                ],
                tags: [],
            },
        ],
    },
];

const SHARED = 'mandor://local-apis/events/example/acceso/login/Denied';

let spies = exampleSpies();
let undo: () => void = () => undefined;

async function renderOpenTree(): Promise<void> {
    collectionStore.getState().openExamples('events', 'acceso/login', true);
    render(
        <>
            <WorkspaceCollection />
            <CollectionSidebar />
        </>,
        { wrapper: AppProviders },
    );

    await screen.findAllByRole('treeitem');
}

function row(name: RegExp): HTMLElement {
    return screen.getByRole('treeitem', { name });
}

beforeEach(() => {
    collectionStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    openAlready(['acceso']);
    vi.spyOn(bridge.collections, 'tree').mockResolvedValue(success(TREE));
    spies = exampleSpies();
    undo = declareRequestWithExamples(spies);
});

afterEach(() => {
    cleanup();
    undo();
    shellStore.getState().reset();
});

describe('the line of an example that calls a shared response', () => {
    it('wears the link at its end, and an example of its own does not', async () => {
        await renderOpenTree();

        expect(within(row(/Denied/u)).getByRole('img', { name: 'Shared' })).toBeVisible();
        expect(within(row(/Creado/u)).queryByRole('img', { name: 'Shared' })).toBeNull();
    });

    it('hands the app the name of the response it calls when it is opened', async () => {
        await renderOpenTree();
        fireEvent.click(row(/Denied/u));

        expect(spies.open).toHaveBeenCalledWith(SHARED, {
            beside: false,
            preview: true,
            shared: 'Denied',
        });
    });

    it('says the same from its menu', async () => {
        await renderOpenTree();
        fireEvent.pointerDown(within(row(/Denied/u)).getByRole('button', { name: 'Row options' }), {
            button: 0,
            ctrlKey: false,
        });
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Open' }));

        expect(spies.open).toHaveBeenCalledWith(SHARED, {
            beside: false,
            preview: false,
            shared: 'Denied',
        });
    });
});
