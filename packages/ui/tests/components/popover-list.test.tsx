import { fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it } from 'vitest';

import { Popover, PopoverList } from '../../src/index.js';

function FieldWithList() {
    const field = useRef<HTMLInputElement>(null);

    return (
        <>
            <input aria-label="Field" ref={field} />
            <Popover anchor={field} modal={false} open>
                <PopoverList id="results" label="Results">
                    <div aria-selected="false" role="option" tabIndex={-1}>
                        One
                    </div>
                </PopoverList>
            </Popover>
        </>
    );
}

describe('a list hung from a field', () => {
    it('is a named list the field can point at', () => {
        render(<FieldWithList />);

        expect(screen.getByRole('listbox', { name: 'Results' })).toHaveAttribute('id', 'results');
    });

    /** The keyboard walks the list from the field: neither opening nor a press may take it. */
    it('leaves the focus in the field, when it opens and when a line is pressed', () => {
        render(<FieldWithList />);

        const pressed = fireEvent.mouseDown(screen.getByRole('option', { name: 'One' }));

        expect(pressed).toBe(false);
        expect(screen.getByRole('listbox').contains(document.activeElement)).toBe(false);
    });
});
