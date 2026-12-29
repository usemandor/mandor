import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CodeSample } from '../../../src/components/editor/CodeSample.js';
import { byPart } from '../../../src/testing/by-part.js';

function inksOf(part: string): string[] {
    return [...byPart(part).querySelectorAll<HTMLElement>('[data-ink]')].map((piece) =>
        piece.style.getPropertyValue('--ink'),
    );
}

describe('a sample of code', () => {
    it('draws its lines numbered, each piece in the colour handed to it', () => {
        render(
            <CodeSample
                lines={[
                    [{ color: '#111111', text: '{' }],
                    [
                        { color: '#222222', text: '  "a"' },
                        { color: '#333333', text: ': 1' },
                    ],
                ]}
            />,
        );

        expect(byPart('code-sample')).toHaveAttribute('aria-hidden', 'true');
        expect(byPart('code-sample').textContent).toBe('1{2  "a": 1');
        expect(inksOf('code-sample')).toEqual(['#111111', '#222222', '#333333']);
    });
});
