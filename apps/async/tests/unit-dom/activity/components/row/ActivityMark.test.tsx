import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ActivityMark } from '../../../../../src/renderer/activity/components/row/ActivityMark.js';

describe('the mark that opens a line of the activity', () => {
    it.each([
        ['inbound', 'text-text-iris'],
        ['outbound', 'text-text-info'],
        ['opened', 'text-text-success'],
        ['failed', 'text-text-error'],
        ['quiet', 'text-text-secondary'],
    ] as const)('says what %s is by its ink, and in words', (tone, ink) => {
        render(
            <ActivityMark label="Recibido" tone={tone}>
                <span />
            </ActivityMark>,
        );

        const mark = screen.getByRole('img', { name: 'Recibido' });

        expect(mark).toHaveClass('size-4.5', ink);
        expect(mark).toHaveAttribute('data-tone', tone);
    });
});
