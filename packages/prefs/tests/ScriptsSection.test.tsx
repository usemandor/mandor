import { MessagesProvider } from '@mandor/i18n';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { ScriptsSection } from '../src/components/dialog/ScriptsSection.js';
import { SectionPreferenceRows } from '../src/components/dialog/SectionPreferenceRows.js';
import { PreferencesProvider } from '../src/preferences-context.js';
import { PREFERENCE_STORAGE_KEY } from '../src/preferences-storage.js';

function renderRows(children: ReactNode) {
    return render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <PreferencesProvider>
                <TooltipProvider>
                    <ToastProvider
                        messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}
                    >
                        {children}
                    </ToastProvider>
                </TooltipProvider>
            </PreferencesProvider>
        </MessagesProvider>,
    );
}

async function optionsOf(name: string): Promise<(string | null)[]> {
    fireEvent.keyDown(screen.getByRole('combobox', { name }), { key: 'ArrowDown' });

    const list = await screen.findByRole('listbox');

    return within(list)
        .getAllByRole('option')
        .map((option) => option.textContent);
}

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

describe('the scripts of the settings', () => {
    it('puts the two limits under the switch and over forgetting the approvals', async () => {
        renderRows(<ScriptsSection />);

        const run = await screen.findByRole('switch', { name: 'Run scripts' });
        const inOrder = [
            run,
            screen.getByRole('combobox', { name: 'Longest time of a script' }),
            screen.getByRole('combobox', { name: 'Largest body a script receives' }),
            screen.getByRole('button', { name: 'Forget approvals' }),
        ];

        inOrder.slice(1).forEach((control, index) => {
            expect(inOrder[index]?.compareDocumentPosition(control)).toBe(
                Node.DOCUMENT_POSITION_FOLLOWING,
            );
        });
    });

    it('reads the times as seconds and a minute, and keeps the one chosen', async () => {
        renderRows(<SectionPreferenceRows section="scripts" />);

        expect(await optionsOf('Longest time of a script')).toEqual([
            '5 seconds',
            '10 seconds',
            '30 seconds',
            '1 minute',
        ]);
        fireEvent.click(screen.getByRole('option', { name: '1 minute' }));

        expect(window.localStorage.getItem(PREFERENCE_STORAGE_KEY)).toBe(
            JSON.stringify({ 'scripts.maxSeconds': '60' }),
        );
    });

    it('reads the sizes the same in every language', async () => {
        renderRows(<SectionPreferenceRows section="scripts" />);

        expect(await optionsOf('Largest body a script receives')).toEqual([
            '2 MB',
            '5 MB',
            '10 MB',
            '25 MB',
        ]);
    });
});
