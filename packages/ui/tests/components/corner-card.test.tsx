import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CornerCard } from '../../src/components/card/CornerCard.js';
import { ProgressLine } from '../../src/components/indicator/ProgressLine.js';

describe('the card of the corner (CornerCard) and its progress (ProgressLine)', () => {
    it('is a named region the keyboard can be left on, fading when it goes', () => {
        const view = render(<CornerCard label="Importing">inside</CornerCard>);
        const card = screen.getByRole('region', { name: 'Importing' });

        expect(card.tabIndex).toBe(-1);
        expect(card.dataset['state']).toBe('open');

        view.rerender(
            <CornerCard label="Importing" leaving>
                inside
            </CornerCard>,
        );

        expect(card.dataset['state']).toBe('closed');
    });

    it('says how far the work has gone', () => {
        render(<ProgressLine label="Import progress" value={0.25} />);

        const line = screen.getByRole<HTMLProgressElement>('progressbar', {
            name: 'Import progress',
        });

        expect([line.value, line.max]).toEqual([0.25, 1]);
    });
});
