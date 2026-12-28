import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { DiffGutter } from '../../../src/components/diff/DiffGutter.js';
import { DiffLine } from '../../../src/components/diff/DiffLine.js';
import { DiffText } from '../../../src/components/diff/DiffText.js';

describe('a compared line', () => {
    afterEach(cleanup);

    it('says its number and its text, and highlights the span that differs', () => {
        render(
            <DiffLine tone="theirs">
                <DiffGutter>7</DiffGutter>
                <DiffText mark={[8, 11]} text="https://qa2.example.com" />
            </DiffLine>,
        );

        expect(screen.getByText('7')).toBeDefined();
        expect(screen.getByText('qa2').tagName).toBe('MARK');
        expect(screen.getByText('qa2').closest('[data-tone]')?.textContent).toBe(
            '7https://qa2.example.com',
        );
    });

    it('highlights nothing in a line with no span, and is plain unless told otherwise', () => {
        const { container } = render(
            <DiffLine>
                <DiffText text="same" />
            </DiffLine>,
        );

        expect(container.querySelector('mark')).toBeNull();
        expect(screen.getByText('same').closest('[data-tone]')?.getAttribute('data-tone')).toBe(
            'plain',
        );
    });
});
