import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { NoTabOpen } from '../../../src/renderer/app/NoTabOpen.js';
import { AppProviders } from '../support/app-providers.js';

/** The `StartPage` of the window, with its `MandorLogo`. */
describe('a group of Mandor Request with no tab in it', () => {
    it('offers what brings a request in, and then what finds one', () => {
        render(<NoTabOpen />, { wrapper: AppProviders });

        const page = screen.getByRole('group', { name: 'Select or open an item' });

        expect(page.querySelector('[data-part="mandor-logo"]')).toBeVisible();
        expect(screen.getAllByRole('button').map((action) => action.textContent)).toEqual([
            'HTTP request',
            'GraphQL request',
            'gRPC request',
            'Import a document',
            'Search workspaceCtrlShiftF',
            'Search commandsCtrlShiftP',
            'Open history',
        ]);
    });
});
