import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
    AddressBar,
    AddressEnd,
    Button,
    IconButton,
    Input,
    TooltipProvider,
} from '../../../src/index.js';
import { cssOf } from '../../styles/theme-values.js';

/** A part that only knows it has nothing to draw once it renders. */
function Nothing() {
    return null;
}

describe('the fused address bar (AddressBar)', () => {
    it('owns the one focus frame and draws a seam between two parts', () => {
        render(
            <AddressBar>
                <Button variant="ghost">GET</Button>
                <Input label="URL" onValueChange={vi.fn()} value="" variant="bare" />
            </AddressBar>,
        );

        const bar = document.querySelector('[data-part="address-bar"]');

        expect(bar).toHaveAttribute('data-focus-frame');
        expect(bar?.querySelectorAll('[data-part="address-bar-seam"]')).toHaveLength(1);
        expect(screen.getByRole('textbox', { name: 'URL' })).toBeInTheDocument();
    });

    it('leaves no seam for a part that draws nothing', () => {
        render(
            <AddressBar>
                <Button variant="ghost">GET</Button>
                {null}
                <Input label="URL" onValueChange={vi.fn()} value="" variant="bare" />
            </AddressBar>,
        );

        expect(document.querySelectorAll('[data-part="address-bar-seam"]')).toHaveLength(1);
    });

    /**
     * A part that decides to draw nothing only once it renders still leaves its seam in the box:
     * first in it, where the seam hides itself instead of drawing a line before the address.
     */
    it('hides the seam a part leaves at the head when it draws nothing', () => {
        render(
            <AddressBar>
                <Nothing />
                <Input label="URL" onValueChange={vi.fn()} value="" variant="bare" />
            </AddressBar>,
        );

        const bar = document.querySelector('[data-part="address-bar"]');

        expect(bar?.firstElementChild).toHaveAttribute('data-part', 'address-bar-seam');
        expect(bar?.firstElementChild).toHaveClass('first:hidden');
    });

    /** Between two parts it is the sheet that sees two seams together: here nothing is laid out. */
    it('hides the seam a part leaves in the middle when it draws nothing', async () => {
        render(
            <AddressBar>
                <Button variant="ghost">GET</Button>
                <Nothing />
                <Input label="URL" onValueChange={vi.fn()} value="" variant="bare" />
            </AddressBar>,
        );

        const [first, second] = document.querySelectorAll('[data-part="address-bar-seam"]');

        expect(first?.nextElementSibling).toBe(second);
        expect(await cssOf('runtime.css')).toMatch(
            /\[data-part='address-bar-seam'\] \+ \[data-part='address-bar-seam'\] \{\s*display: none;/,
        );
    });

    /** The address and the verb beside it stand at one height, taller than a field. */
    it('stands at the height of an address', () => {
        render(
            <AddressBar>
                <Input label="URL" onValueChange={vi.fn()} value="" variant="bare" />
            </AddressBar>,
        );

        expect(document.querySelector('[data-part="address-bar"]')).toHaveClass('h-address');
    });

    it('draws no seam before the AddressEnd, which closes the address from inside', () => {
        render(
            <TooltipProvider>
                <AddressBar>
                    <Button variant="ghost">GET</Button>
                    <Input label="URL" onValueChange={vi.fn()} value="" variant="bare" />
                    <AddressEnd>
                        <IconButton icon="code" label="Code" />
                    </AddressEnd>
                </AddressBar>
            </TooltipProvider>,
        );

        expect(document.querySelectorAll('[data-part="address-bar-seam"]')).toHaveLength(1);
        expect(
            screen.getByRole('button', { name: 'Code' }).closest('[data-part="address-bar"]'),
        ).not.toBeNull();
    });
});
