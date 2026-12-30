import { MessagesProvider } from '@mandor/i18n';
import { PreferencesProvider } from '@mandor/prefs';
import type * as Repos from '@mandor/repos';
import { shellStore } from '@mandor/shell';
import { allByPart, byPart } from '@mandor/ui/testing';
import { act, cleanup, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AsyncApp } from '../../../src/renderer/app/AsyncApp.js';

// Opening the origin is what the window does first and what this file is least about: the boot
// belongs to the package that owns the origins, and it is tested there.
vi.mock('@mandor/repos', async () => {
    const repos = await vi.importActual<typeof Repos>('@mandor/repos');

    return { ...repos, useOriginBoot: () => undefined };
});

/** The header of every section, in the order the sidebar drew them. */
function sectionTitles(): (string | undefined)[] {
    return allByPart('collapsible').map(
        (section) =>
            section.querySelector('[data-part="collapsible-title"]')?.textContent ?? undefined,
    );
}

/** The window loads its data as it opens; the flush lets those loads land inside act. */
async function renderApp() {
    const view = render(
        <PreferencesProvider>
            <MessagesProvider preferences={{ language: 'es' }}>
                <AsyncApp />
            </MessagesProvider>
        </PreferencesProvider>,
    );

    await act(() => Promise.resolve());

    return view;
}

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'personal' });
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the lateral of the async window', () => {
    /** Where each section sits is a decision of the app, not of whoever declares it. */
    it('draws its four sections in the order the window gives them', async () => {
        await renderApp();

        expect(sectionTitles()).toEqual(['Documentos', 'Colecciones', 'Modelos', 'Conexiones']);
    });

    /** The searcher is the header of the bar, always unfolded, above every section. */
    it('keeps the searcher in the header of the bar, outside the sections', async () => {
        await renderApp();

        expect(sectionTitles()).not.toContain('Buscar en el workspace');
        expect(allByPart('sidebar-header')).toHaveLength(1);
    });

    /** The others are as tall as what they hold; the collection takes the rest. */
    it('gives the collection of the workspace the middle place and the room left', async () => {
        await renderApp();

        const filling = allByPart('sidebar-slot').filter(
            (slot) => slot.dataset['fills'] === 'true',
        );

        expect(filling).toHaveLength(1);
        expect(filling[0]).toHaveTextContent('Colecciones');
    });

    /** The documents come in at the heading of the collections, and leave by each collection. */
    it('carries the door to import in the heading of the collections', async () => {
        await renderApp();

        const door = within(byPart('sidebar-sections')).getByRole('button', {
            name: 'Importar un documento',
        });

        expect(door).toBeVisible();
    });
});
