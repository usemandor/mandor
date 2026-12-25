import type { PropsWithChildren, ReactNode } from 'react';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RowLabel } from '../../../src/components/row/RowLabel.js';
import { RowNameProvider, useRowNameId } from '../../../src/components/row/row-name.js';
import { TooltipProvider } from '../../../src/components/tooltip/TooltipProvider.js';
import { byPart } from '../../../src/testing/by-part.js';

function RowWrapper({ children }: PropsWithChildren): ReactNode {
    return <RowNameProvider value="gateway-row">{children}</RowNameProvider>;
}

describe('the name a row keeps', () => {
    it('offers nothing to a label that stands outside a row', () => {
        const { result } = renderHook(() => useRowNameId());

        expect(result.current).toBeUndefined();
    });

    it('hands the row the id its label has to carry', () => {
        const { result } = renderHook(() => useRowNameId(), { wrapper: RowWrapper });

        expect(result.current).toBe('gateway-row');
    });

    it('is what the label inside the row is announced by', () => {
        render(
            <RowWrapper>
                <RowLabel>pasarela de pagos</RowLabel>
            </RowWrapper>,
        );

        const label = screen.getByText('pasarela de pagos');

        expect(label).toHaveAttribute('id', 'gateway-row');
        expect(label).toHaveAttribute('data-part', 'row-label');
    });
});

/** A name wider than the room it has; jsdom lays nothing out, so the widths are said here. */
function cutBy(room: number): void {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(room);
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(100);
}

function pointAtLabel(): void {
    render(
        <TooltipProvider delayDuration={0}>
            <RowWrapper>
                <RowLabel>pasarela de pagos</RowLabel>
            </RowWrapper>
        </TooltipProvider>,
    );
    fireEvent.pointerEnter(byPart('row-label'));
    fireEvent.pointerMove(screen.getByText('pasarela de pagos'));
}

describe('the name of a row under the pointer', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('is said whole once the row cuts it, and goes with the pointer', async () => {
        cutBy(40);
        pointAtLabel();

        await expect(screen.findByRole('tooltip')).resolves.toHaveTextContent('pasarela de pagos');

        fireEvent.pointerLeave(
            screen.getByText('pasarela de pagos', { selector: '[data-part="row-label"] *' }),
        );
        fireEvent.pointerMove(document.body, { clientX: 500, clientY: 500 });

        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
        expect(byPart('row-label')).toHaveAttribute('id', 'gateway-row');
    });

    /** A press goes to what the pointer came over: a node swapped in between would lose it. */
    it('stays the node it was, so a press on it is not lost', () => {
        render(<RowLabel>pasarela de pagos</RowLabel>, { wrapper: TooltipProvider });

        const label = byPart('row-label');

        fireEvent.pointerEnter(label);

        expect(byPart('row-label')).toBe(label);
        expect(label).toHaveTextContent('pasarela de pagos');
    });

    it('is not repeated while it is whole', () => {
        cutBy(100);
        pointAtLabel();

        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
        expect(byPart('row-label')).not.toHaveAttribute('title');
    });
});
