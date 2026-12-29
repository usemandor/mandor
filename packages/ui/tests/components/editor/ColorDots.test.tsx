import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ColorDots } from '../../../src/components/editor/ColorDots.js';
import { byPart } from '../../../src/testing/by-part.js';

describe('a row of color dots', () => {
    it('draws one dot for each color, in their order, and leaves them unread', () => {
        const { rerender } = render(<ColorDots colors={['#111111', '#222222']} />);
        const inks = () =>
            [...byPart('color-dots').querySelectorAll<HTMLElement>('[data-ink]')].map((dot) =>
                dot.style.getPropertyValue('--ink'),
            );

        expect(inks()).toEqual(['#111111', '#222222']);
        expect(byPart('color-dots')).toHaveAttribute('aria-hidden', 'true');

        rerender(<ColorDots colors={['#333333', '#444444']} />);

        expect(inks()).toEqual(['#333333', '#444444']);
    });
});
