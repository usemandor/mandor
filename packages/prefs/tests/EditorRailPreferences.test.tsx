import { EditorRail, EditorRailButton } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { PreferencesApplication } from '../src/preferences-application.js';
import { PreferencesProvider } from '../src/preferences-context.js';
import { settingsDialogStore } from '../src/settings-dialog-store.js';

afterEach(() => {
    cleanup();
    settingsDialogStore.getState().close();
    window.localStorage.clear();
});

/** Spanish, so the words of the menu are the ones the test reads, with what else is stored. */
function store(values: Record<string, string>) {
    window.localStorage.setItem(
        'mandor.preferences',
        JSON.stringify({ 'appearance.language': 'es', ...values }),
    );
}

function drawWindow() {
    return render(
        <PreferencesProvider>
            <PreferencesApplication>
                <EditorRail label="Acciones">
                    <EditorRailButton icon="format" label="Formatear" />
                </EditorRail>
            </PreferencesApplication>
        </PreferencesProvider>,
    );
}

function openRailMenu() {
    fireEvent.contextMenu(screen.getByRole('toolbar', { name: 'Acciones' }));
}

describe('the side the rails of the window stand on', () => {
    it('keeps the rails on the right until the person says otherwise', () => {
        store({});
        drawWindow();

        expect(byPart('editor-rail')).toHaveAttribute('data-side', 'right');
    });

    it('stands them where the stored preference says', () => {
        store({ 'editor.railSide': 'left' });
        drawWindow();

        expect(byPart('editor-rail')).toHaveAttribute('data-side', 'left');
    });

    it('moves every rail and stores the side when the menu of one asks for it', async () => {
        store({});
        drawWindow();
        openRailMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Mover a la izquierda' }));

        expect(byPart('editor-rail')).toHaveAttribute('data-side', 'left');
        expect(JSON.parse(window.localStorage.getItem('mandor.preferences') ?? '{}')).toEqual(
            expect.objectContaining({ 'editor.railSide': 'left' }),
        );
    });

    it('offers the way back from the left', async () => {
        store({ 'editor.railSide': 'left' });
        drawWindow();
        openRailMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Mover a la derecha' }));

        expect(byPart('editor-rail')).toHaveAttribute('data-side', 'right');
    });

    it('opens the settings from the menu', async () => {
        store({});
        drawWindow();
        openRailMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Configuración del editor…' }));

        expect(settingsDialogStore.getState().open).toBe(true);
        expect(settingsDialogStore.getState().section).toBe('general');
    });
});
