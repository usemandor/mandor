import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EditableLine } from '../../../src/components/input/EditableLine.js';

function line(value: string) {
    const onValueChange = vi.fn();
    const painted = (next: string) => (
        <EditableLine
            disabled={false}
            invalid={false}
            label="URL"
            onValueChange={onValueChange}
            value={next}
        />
    );
    const { rerender } = render(painted(value));

    return {
        onValueChange,
        textbox: screen.getByRole('textbox', { name: 'URL' }),
        write: (next: string) => {
            rerender(painted(next));
        },
    };
}

describe('who wrote the text of a line', () => {
    /** Nothing typed is no draft: what another machine or a script wrote must not be undone. */
    it('shows an outside write to a focused line nobody typed in, and hands nothing back', () => {
        const { onValueChange, textbox, write } = line('wss://local');

        fireEvent.focus(textbox);
        write('wss://external');

        expect(textbox).toHaveTextContent('wss://external');

        fireEvent.blur(textbox);

        expect(onValueChange).not.toHaveBeenCalled();
        expect(textbox).toHaveTextContent('wss://external');
    });
});
