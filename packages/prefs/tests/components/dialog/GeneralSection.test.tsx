import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { GeneralSection } from '../../../src/components/dialog/GeneralSection.js';
import { PreferencesProvider } from '../../../src/preferences-context.js';
import { PREFERENCE_STORAGE_KEY } from '../../../src/preferences-storage.js';

afterEach(() => {
    cleanup();
});

function renderGeneral() {
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <PreferencesProvider>
                <TooltipProvider>
                    <GeneralSection />
                </TooltipProvider>
            </PreferencesProvider>
        </MessagesProvider>,
    );
}

function kept(): Record<string, unknown> {
    const stored: unknown = JSON.parse(window.localStorage.getItem(PREFERENCE_STORAGE_KEY) ?? '{}');

    return typeof stored === 'object' && stored !== null ? { ...stored } : {};
}

describe('the general section of the settings', () => {
    it('parts what changes the application from what changes only the code editors', () => {
        renderGeneral();

        const app = screen.getByRole('region', { name: 'Application' });
        const editors = screen.getByRole('region', { name: 'Code editors' });

        expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
            'Application',
            'Code editors',
        ]);
        expect(within(app).getAllByRole('combobox')[0]).toHaveAccessibleName('Language');
        expect(within(app).getByRole('button', { name: /^Application font/ })).toBeVisible();
        expect(within(editors).getByRole('button', { name: /^Editor font/ })).toBeVisible();
        expect(within(app).queryByRole('button', { name: /^Editor font/ })).toBeNull();
        expect(within(editors).queryByRole('button', { name: /^Application font/ })).toBeNull();
    });

    it('keeps a switch turned in the application group for the next window', () => {
        renderGeneral();

        const group = screen.getByRole('region', { name: 'Application' });

        fireEvent.click(within(group).getByRole('switch', { name: 'Always open in a new tab' }));

        expect(kept()).toMatchObject({ 'tabs.alwaysNew': 'on' });
    });
});
