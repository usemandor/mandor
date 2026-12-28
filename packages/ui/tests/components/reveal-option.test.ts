import { describe, expect, it, vi } from 'vitest';

import { revealOption } from '../../src/components/input/reveal-option.js';

describe('revealOption', () => {
    it('scrolls no further than it takes to show the option', () => {
        const scrollIntoView = vi.fn();
        const option = Object.assign(document.createElement('div'), { scrollIntoView });

        revealOption(option);

        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    });

    it('has nothing to do once the option is gone', () => {
        expect(() => {
            revealOption(null);
        }).not.toThrow();
    });
});
