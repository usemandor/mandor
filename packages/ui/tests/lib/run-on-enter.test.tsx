import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Input, TooltipProvider } from '../../src/index.js';
import { runOnEnter } from '../../src/lib/run-on-enter.js';

function draw(run: () => void): HTMLElement {
    render(
        <TooltipProvider>
            <Input
                label="Nombre"
                onKeyDown={runOnEnter(run)}
                onValueChange={vi.fn()}
                value="Pagos"
            />
        </TooltipProvider>,
    );

    return screen.getByRole('textbox', { name: 'Nombre' });
}

describe('Enter in a one-line field', () => {
    it('does what the main button of the form does, and no other key does', () => {
        const run = vi.fn();
        const field = draw(run);

        fireEvent.keyDown(field, { key: 'a' });
        expect(run).not.toHaveBeenCalled();

        fireEvent.keyDown(field, { key: 'Enter' });
        expect(run).toHaveBeenCalledOnce();
    });

    it('leaves alone the Enter that takes a word an input method proposes', () => {
        const run = vi.fn();

        fireEvent.keyDown(draw(run), { isComposing: true, key: 'Enter' });

        expect(run).not.toHaveBeenCalled();
    });
});
