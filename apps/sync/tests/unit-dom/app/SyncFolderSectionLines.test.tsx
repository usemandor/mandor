import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { PreferencesProvider } from '@mandor/prefs';
import type * as Repos from '@mandor/repos';
import { bridge, selectTabs, shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SyncApp } from '../../../src/renderer/app/SyncApp.js';

// Opening the origin is what the window does first and what this file is least about: the boot
// belongs to the package that owns the origins, and it is tested there.
vi.mock('@mandor/repos', async () => {
    const repos = await vi.importActual<typeof Repos>('@mandor/repos');

    return { ...repos, useOriginBoot: () => undefined };
});

/** The window loads its data as it opens; the flush lets those loads land inside act. */
async function renderApp(): Promise<void> {
    render(
        <PreferencesProvider>
            <MessagesProvider preferences={{ language: 'en' }}>
                <SyncApp />
            </MessagesProvider>
        </PreferencesProvider>,
    );

    await act(() => Promise.resolve());
}

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'personal' });
    vi.spyOn(bridge.collections, 'tree').mockResolvedValue(
        success([{ kind: 'collection', name: 'Tienda', path: 'tienda', children: [] }]),
    );
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
    vi.restoreAllMocks();
});

describe('the menu of a collection in Mandor Request', () => {
    it('opens the tab of the collection on each section by its own line', async () => {
        await renderApp();

        fireEvent.pointerDown(await screen.findByRole('button', { name: 'Row options' }), {
            button: 0,
            ctrlKey: false,
        });

        const lines = ['Docs', 'Variables', 'Auth', 'Headers', 'Scripts'];

        for (const name of lines) {
            expect(await screen.findByRole('menuitem', { name })).toBeVisible();
        }

        fireEvent.click(screen.getByRole('menuitem', { name: 'Auth' }));

        const [opened] = selectTabs(shellStore.getState());

        expect(opened?.resource).toContain('tienda');
        expect(shellStore.getState().sections[opened?.resource ?? '']).toBe('auth');
        expect(screen.queryByRole('dialog')).toBeNull();
    });
});

describe('the menu of a collection and of a folder where there are shared responses', () => {
    const request = (path: string) => ({
        itemKind: 'request',
        kind: 'item' as const,
        name: path,
        path: `tienda/${path}`,
        tags: [],
    });

    beforeEach(() => {
        const folder = {
            children: [request('pedidos/crear')],
            kind: 'folder' as const,
            name: 'Pedidos',
            path: 'tienda/pedidos',
        };

        vi.spyOn(bridge.collections, 'tree').mockResolvedValue(
            success([{ kind: 'collection', name: 'Tienda', path: 'tienda', children: [folder] }]),
        );
        vi.spyOn(bridge.model, 'list').mockResolvedValue(
            success([
                {
                    kind: 'response',
                    name: 'Denied',
                    path: 'Denied',
                    status: '401',
                    title: 'Denied',
                },
            ]),
        );
    });

    it('both offer to add one to all their requests', async () => {
        await renderApp();
        fireEvent.click(await screen.findByRole('treeitem', { name: /Tienda/u }));

        for (const row of [/Tienda/u, /Pedidos/u]) {
            const options = within(await screen.findByRole('treeitem', { name: row }));

            fireEvent.pointerDown(options.getByRole('button', { name: 'Row options' }), {
                button: 0,
                ctrlKey: false,
            });

            expect(
                await screen.findByRole('menuitem', { name: 'Add example to all' }),
            ).toBeVisible();
            fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
            await waitFor(() => {
                expect(screen.queryByRole('menu')).toBeNull();
            });
        }
    });
});
