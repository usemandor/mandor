import { TooltipProvider } from '@mandor/ui';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ActivityHint } from '../../../../../src/renderer/activity/components/row/ActivityHint.js';
import { RowPointerContext } from '../../../../../src/renderer/activity/row-pointer.js';

function draw(pointed: boolean): void {
    render(
        <TooltipProvider>
            <RowPointerContext value={{ entryId: 'e1', pointed }}>
                <ActivityHint className="shrink-0" content="12,712 bytes">
                    12.7 kB
                </ActivityHint>
            </RowPointerContext>
        </TooltipProvider>,
    );
}

describe('a cell of a row with more to say', () => {
    /** A tooltip is several parts, and the list takes hundreds of rows a second. */
    it('mounts no tooltip while the pointer is on another row', () => {
        draw(false);

        expect(screen.getByText('12.7 kB')).not.toHaveAttribute('data-state');
    });

    it('offers it on the row under the pointer', () => {
        draw(true);

        expect(screen.getByText('12.7 kB')).toHaveAttribute('data-state', 'closed');
    });
});
