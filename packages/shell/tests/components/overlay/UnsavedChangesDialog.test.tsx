import { MessagesProvider } from '@mandor/i18n';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UnsavedChangesDialog, type TabSaveOutcome } from '../../../src/index.js';
import { type UnsavedAsk, unsavedQuestion } from '../../../src/tab/unsaved-question.js';

const notified = vi.fn();

function Window({ children }: PropsWithChildren) {
    return (
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <ToastProvider
                    messages={{ close: 'Cerrar aviso', label: 'Notice', region: 'Notices' }}
                    onNotify={notified}
                >
                    {children}
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}

/** The question of a tab, as closing it words it: named by its title, saved by its kind. */
function questionOf(save?: () => Promise<TabSaveOutcome>): UnsavedAsk {
    return {
        save,
        words: (translate) => ({
            body: translate('shell:unsavedBody'),
            title: translate('shell:unsavedTitle', { title: 'Login' }),
        }),
    };
}

function ask(save?: () => Promise<TabSaveOutcome>): Promise<boolean> {
    const answer = unsavedQuestion.getState().ask(questionOf(save));

    render(<UnsavedChangesDialog />, { wrapper: Window });

    return answer;
}

/** The dialog goes once the answer is given: the save, if any, has come back by then. */
async function answered(): Promise<void> {
    await waitFor(() => {
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
}

afterEach(() => {
    cleanup();
    notified.mockClear();
    unsavedQuestion.setState({ asking: null });
});

describe('the question unsaved work asks before it goes', () => {
    it('says what it was asked with and lets the work go once it is saved', async () => {
        const save = vi.fn().mockResolvedValue(null);

        const answer = ask(save);

        expect(
            await screen.findByRole('alertdialog', { name: '¿Guardar los cambios de «Login»?' }),
        ).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
        await answered();

        await expect(answer).resolves.toBe(true);
        expect(save).toHaveBeenCalledOnce();
    });

    it('keeps the tab and says why when the save is refused', async () => {
        const answer = ask(vi.fn().mockResolvedValue('fs-write'));

        fireEvent.click(await screen.findByRole('button', { name: 'Guardar' }));
        await answered();

        await expect(answer).resolves.toBe(false);
        expect(notified).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
    });

    it('keeps the tab and says nothing when the person stayed while saving', async () => {
        const answer = ask(vi.fn().mockResolvedValue('kept'));

        fireEvent.click(await screen.findByRole('button', { name: 'Guardar' }));
        await answered();

        await expect(answer).resolves.toBe(false);
        expect(notified).not.toHaveBeenCalled();
    });

    /** A save that broke instead of answering must not leave the question saving for ever. */
    it('keeps the tab and says so when the save breaks', async () => {
        const answer = ask(vi.fn().mockRejectedValue(new Error('the window lost main')));

        fireEvent.click(await screen.findByRole('button', { name: 'Guardar' }));
        await answered();

        await expect(answer).resolves.toBe(false);
        expect(notified).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
    });

    it('lets the tab go without saving, or keeps it, as answered', async () => {
        const discarded = ask(vi.fn());

        fireEvent.click(await screen.findByRole('button', { name: 'No guardar' }));
        await answered();

        await expect(discarded).resolves.toBe(true);

        let kept: Promise<boolean> = Promise.resolve(true);

        act(() => {
            kept = unsavedQuestion.getState().ask(questionOf(vi.fn()));
        });
        fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
        await answered();

        await expect(kept).resolves.toBe(false);
    });

    it('offers no save for work with nowhere to go, in its own words', async () => {
        void unsavedQuestion.getState().ask({
            words: () => ({ body: 'Se pierde.', discard: 'Descartar', title: '¿Descartar?' }),
        });
        render(<UnsavedChangesDialog />, { wrapper: Window });

        await screen.findByRole('alertdialog');

        expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Descartar' })).toBeVisible();
    });
});
