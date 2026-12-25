import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CardLink } from '../../src/components/card/CardLink.js';
import { CornerCard } from '../../src/components/card/CornerCard.js';
import { CornerStack } from '../../src/components/card/CornerStack.js';
import { ProgressLine } from '../../src/components/indicator/ProgressLine.js';

describe('the card of the corner (CornerCard), its lines (CardLink) and its progress (ProgressLine)', () => {
    it('stands with the others of the corner in one stack (CornerStack), in the order given', () => {
        const view = render(
            <CornerStack>
                <CornerCard label="Exporting">first</CornerCard>
                <CornerCard label="Importing">second</CornerCard>
            </CornerStack>,
        );
        const names = [...view.container.querySelectorAll('[data-part="corner-stack"] > *')].map(
            (card) => card.getAttribute('aria-label'),
        );

        expect(names).toEqual(['Exporting', 'Importing']);
    });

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

    it('has lines that take the person somewhere, out of the way of the tabulator when told', () => {
        const pressed = vi.fn();

        render(
            <CardLink onClick={pressed} tabIndex={-1}>
                Orders
            </CardLink>,
        );
        const line = screen.getByRole('button', { name: 'Orders' });

        fireEvent.click(line);

        expect(pressed).toHaveBeenCalledOnce();
        expect(line.tabIndex).toBe(-1);
        // The grey of a row says where the keyboard is; the frame of a button would draw a line.
        expect(line.dataset['focusFrame']).toBeUndefined();
    });

    it('says how far the work has gone', () => {
        render(<ProgressLine label="Import progress" value={0.25} />);

        const line = screen.getByRole<HTMLProgressElement>('progressbar', {
            name: 'Import progress',
        });

        expect([line.value, line.max]).toEqual([0.25, 1]);
    });
});
