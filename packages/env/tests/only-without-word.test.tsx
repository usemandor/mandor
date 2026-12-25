import { byPart } from '@mandor/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { onlyWithoutWord } from '../src/components/key-value/only-without-word.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('the tooltip of a command that may put its word away', () => {
    it.each([
        ['stays shut while the word is in sight', 90, true],
        ['opens once the word is put away', 1, false],
    ])('%s', (_, width, shut) => {
        const seen = vi.fn();

        render(
            <button
                onFocus={(event) => {
                    onlyWithoutWord(event);
                    seen(event.defaultPrevented);
                }}
                type="button"
            >
                <span data-part="key-value-word">Presets</span>
            </button>,
        );
        vi.spyOn(byPart('key-value-word'), 'clientWidth', 'get').mockReturnValue(width);
        fireEvent.focus(screen.getByRole('button'));

        expect(seen).toHaveBeenCalledWith(shut);
    });
});
