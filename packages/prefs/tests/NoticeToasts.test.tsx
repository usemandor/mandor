import { shellStore } from '@mandor/shell';
import { TooltipProvider, useToast } from '@mandor/ui';
import { allByPart, byPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { NoticeToasts } from '../src/NoticeToasts.js';
import { PreferencesApplication } from '../src/preferences-application.js';
import { PreferencesProvider, usePreferences } from '../src/preferences-context.js';

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
    window.localStorage.clear();
});

/** What a window does around its notices: raise one, and let the reader pick a corner. */
function Controls() {
    const { writePreference } = usePreferences();
    const { notify } = useToast();

    return (
        <>
            <button
                onClick={() => {
                    notify({ title: 'No se pudo guardar', tone: 'error' });
                }}
                type="button"
            >
                Fallar
            </button>
            <button
                onClick={() => {
                    writePreference('notices.position', 'top-left');
                }}
                type="button"
            >
                Arriba
            </button>
            <button
                onClick={() => {
                    writePreference('notices.position', 'bottom-left');
                }}
                type="button"
            >
                Abajo
            </button>
        </>
    );
}

function drawWindow(stored: Record<string, string> = {}) {
    window.localStorage.setItem(
        'mandor.preferences',
        JSON.stringify({ 'appearance.language': 'es', ...stored }),
    );

    return render(
        <PreferencesProvider>
            <PreferencesApplication>
                <TooltipProvider>
                    <NoticeToasts>
                        <Controls />
                    </NoticeToasts>
                </TooltipProvider>
            </PreferencesApplication>
        </PreferencesProvider>,
    );
}

function press(name: string) {
    fireEvent.click(screen.getByRole('button', { name }));
}

describe('the notices of a window', () => {
    it('stands them bottom right, and says nothing as the window opens', () => {
        drawWindow();

        expect(byPart('toast-viewport')).toHaveAttribute('data-position', 'bottom-right');
        expect(allByPart('toast')).toEqual([]);
    });

    it('opens in the stored corner without a sample', () => {
        drawWindow({ 'notices.position': 'top-right' });

        expect(byPart('toast-viewport')).toHaveAttribute('data-position', 'top-right');
        expect(allByPart('toast')).toEqual([]);
    });

    /** Two corners tried in a row are one sample, standing where the last one says. */
    it('shows one sample in the corner just picked', () => {
        drawWindow();
        press('Arriba');
        press('Abajo');

        expect(byPart('toast-viewport')).toHaveAttribute('data-position', 'bottom-left');
        expect(allByPart('toast').map((toast) => toast.textContent)).toEqual([
            'Los avisos aparecen aquí',
        ]);
    });

    it('records what it raises, and floats nothing while the record is open', () => {
        drawWindow();
        act(() => {
            shellStore.getState().setNoticesOpen(true);
        });
        press('Fallar');

        expect(allByPart('toast')).toEqual([]);
        expect(shellStore.getState().notices.map((notice) => notice.title)).toEqual([
            'No se pudo guardar',
        ]);
    });
});
