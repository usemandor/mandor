import { CodeIcon } from '@mandor/icons';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CodeInput } from '../../../src/components/input/CodeInput.js';
import { byPart } from '../../../src/testing/by-part.js';

describe('the field a piece of code is pasted into', () => {
    it('draws its glyph in front of the line, in the type of the editors', () => {
        render(<CodeInput label="Command" onValueChange={vi.fn()} value="" />);

        const glyph = byPart('input').querySelector('svg');
        const code = render(<CodeIcon size="sm" />).container.querySelector('path');

        expect(glyph?.querySelector('path')).toHaveAttribute('d', code?.getAttribute('d'));
        expect(glyph).toHaveAttribute('aria-hidden', 'true');
        expect(byPart('input')).toHaveClass('font-mono', 'border-border-strong');
    });

    it('hands what is pasted and typed to whoever holds it', () => {
        const onPasteText = vi.fn(() => true);
        const onValueChange = vi.fn();

        render(
            <CodeInput
                label="Command"
                onPasteText={onPasteText}
                onValueChange={onValueChange}
                value=""
            />,
        );
        const line = screen.getByRole('textbox', { name: 'Command' });

        fireEvent.paste(line, { clipboardData: { getData: () => 'curl http://a.test' } });

        expect(onPasteText).toHaveBeenCalledWith('curl http://a.test', expect.anything());

        line.textContent = 'curl';
        fireEvent.input(line);

        expect(onValueChange).toHaveBeenCalledWith('curl');
    });
});
