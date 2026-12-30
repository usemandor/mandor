import { EmptyAction, EmptyActions } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { StartPage } from '../../../src/index.js';

/** The page wears the `MandorLogo`. */
describe('what a group shows while it holds no tab (StartPage)', () => {
    it('is a named group with what can be started from it', () => {
        render(
            <StartPage label="Select or open an item">
                <EmptyActions>
                    <EmptyAction icon="add">HTTP request</EmptyAction>
                </EmptyActions>
            </StartPage>,
        );

        const page = screen.getByRole('group', { name: 'Select or open an item' });

        expect(within(page).getByRole('button', { name: 'HTTP request' })).toBeVisible();
    });

    it('keeps its mark out of what is read aloud', () => {
        render(<StartPage label="Select or open an item" />);

        expect(byPart('mandor-logo')).toHaveAttribute('aria-hidden', 'true');
    });
});
