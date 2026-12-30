import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { EmptyActions, EmptyArea, EmptyHint } from '../../../src/index.js';
import { EmptyKeys } from '../../../src/components/panel/EmptyKeys.js';
import { byPart } from '../../../src/testing/by-part.js';

describe('a line of an empty region that only says something (EmptyHint)', () => {
    it('stands in the middle of its region and is nothing to press', () => {
        render(
            <EmptyArea>
                <EmptyActions>
                    <EmptyHint icon="info">Select some text first</EmptyHint>
                </EmptyActions>
            </EmptyArea>,
        );

        expect(byPart('empty-area')).toContainElement(byPart('empty-hint'));
        expect(screen.getByText('Select some text first')).toBeVisible();
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('draws each key of a shortcut on its own (EmptyKeys)', () => {
        render(<EmptyKeys shortcut="Ctrl+Shift+F" />);

        const keys = byPart('empty-keys').querySelectorAll('kbd');

        expect([...keys].map((key) => key.textContent)).toEqual(['Ctrl', 'Shift', 'F']);
    });
});
