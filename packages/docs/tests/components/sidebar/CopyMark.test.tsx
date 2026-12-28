import type { DocNode } from '@mandor/schema';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CopyMark } from '../../../src/components/sidebar/CopyMark.js';
import { AppProviders } from '../../support/app-providers.js';

const DOC: DocNode = { kind: 'doc', path: 'a/readme.md', name: 'readme.md', title: 'Readme' };

function mark(node: DocNode): HTMLElement | null {
    render(<CopyMark node={node} />, { wrapper: AppProviders });

    return screen.queryByRole('img', { name: 'Another document uses the same file name' });
}

describe('the mark of a doc whose file name is taken', () => {
    it('says why on the row of the copy', () => {
        expect(mark({ ...DOC, duplicate: true })).not.toBeNull();
    });

    it('is on no other doc, nor on a folder that holds a copy', () => {
        expect(mark(DOC)).toBeNull();
        expect(
            mark({
                kind: 'folder',
                path: 'a',
                title: 'A',
                children: [{ ...DOC, duplicate: true }],
            }),
        ).toBeNull();
    });
});
