import { render } from '@testing-library/react';
import type { ComponentType } from 'react';
import { describe, expect, it } from 'vitest';

import { DocsIcon, FormatIcon } from '../src/index.js';

type Glyph = ComponentType<Record<string, never>>;

/** The first move of every path, which is how the rail's CSS tells the pieces apart by position. */
function startsOf(Draw: Glyph): string[] {
    const { container, unmount } = render(<Draw />);
    const starts = [...container.querySelectorAll('path')].map(
        (path) => /^M\s*([\d.]+)[\s,]+([\d.]+)/.exec(path.getAttribute('d') ?? '')?.[0] ?? '',
    );

    unmount();

    return starts.map((start) => start.replaceAll(/[\s,]+/g, ' '));
}

describe('the glyphs the rail moves by path position', () => {
    it('keeps the wand first and the three sparks after it, top right first', () => {
        expect(startsOf(FormatIcon)).toEqual(['M8.72956 4.56346', 'M13.5 1', 'M3.5 3', 'M12.5 12']);
    });

    it('keeps the cover, the edge, the raised leaf and, last, the lines the leaf covers', () => {
        expect(startsOf(DocsIcon)).toEqual([
            'M1.9 3.26',
            'M2.748 4.393',
            'M8.474 5.169',
            'M4.126 6.719',
        ]);
    });
});
