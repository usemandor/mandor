import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ActivityDetailText } from '../../../../../src/renderer/activity/components/row/ActivityDetailText.js';

describe('the detail of a line', () => {
    it('reads on one line, a payload in the ink of the content and a note aside', () => {
        render(
            <>
                <ActivityDetailText ink="message" part="activity-preview">
                    hola
                </ActivityDetailText>
                <ActivityDetailText ink="note">Conectada</ActivityDetailText>
            </>,
        );

        expect(screen.getByText('hola')).toHaveClass('truncate', 'text-text-primary');
        expect(screen.getByText('hola')).toHaveAttribute('data-part', 'activity-preview');
        expect(screen.getByText('Conectada')).toHaveClass('truncate', 'text-text-secondary');
        expect(screen.queryByRole('img')).toBeNull();
    });

    /** The text is what gives way: the warning is never the part that gets cut. */
    it('keeps its warning out of the text that truncates', () => {
        render(
            <ActivityDetailText ink="message" unmet="No cumple su schema">
                hola
            </ActivityDetailText>,
        );

        const warning = screen.getByRole('img', { name: 'No cumple su schema' });

        expect(warning).toHaveClass('text-text-warning');
        expect(screen.getByText('hola')).not.toContainElement(warning);
    });
});
