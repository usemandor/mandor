import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { LimitsSection } from '../../../src/components/dialog/LimitsSection.js';
import { PreferencesProvider } from '../../../src/preferences-context.js';

afterEach(() => {
    cleanup();
});

function renderLimits() {
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <PreferencesProvider>
                <TooltipProvider>
                    <LimitsSection />
                </TooltipProvider>
            </PreferencesProvider>
        </MessagesProvider>,
    );
}

function rowsOf(group: string): (string | null)[] {
    return within(screen.getByRole('region', { name: group }))
        .getAllByRole('combobox')
        .map((box) => box.textContent);
}

describe('the limits section of the settings', () => {
    it('groups the limits of an import, of bodies and messages, and of schemas and search', () => {
        renderLimits();

        expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
            'Import',
            'Bodies and messages',
            'Schemas and search',
        ]);
    });

    it('shows each limit at what Mandor ships it at', () => {
        renderLimits();

        expect(rowsOf('Import')).toEqual(['256 MB', '1 GB', '1 minute']);
        expect(rowsOf('Bodies and messages')).toEqual(['5 MB', '1 MB', '256 kB', '2 MB']);
        expect(rowsOf('Schemas and search')).toEqual(['16 MB', '1 MB', '500 results']);
    });
});
