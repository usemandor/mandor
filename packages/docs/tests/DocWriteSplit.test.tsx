import { editorAt, editorsIn } from '@mandor/ui/testing/editors-in';
import { byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DocWriteSplit } from '../src/components/surface/DocWriteSplit.js';

import { AppProviders } from './support/app-providers.js';

const DOC = '# Guía\n\n- [ ] Probar\n';
const KEY = 'mandor://local-apis/events/doc/guia.md';

function split(preview = true) {
    const onChange = vi.fn();
    const doc = { label: 'Doc editor', modelKey: KEY, onChange, place: KEY, value: DOC };
    const shown = render(<DocWriteSplit doc={doc} preview={preview} />, { wrapper: AppProviders });

    return {
        onChange,
        show: (next: boolean) => {
            shown.rerender(<DocWriteSplit doc={doc} preview={next} />);
        },
    };
}

describe('the markdown with its page beside it', () => {
    it('stands the two halves side by side, with a line between them to drag', async () => {
        split();

        expect(await editorAt(0)).toBeDefined();
        expect(screen.getByRole('separator', { name: 'Editor width' })).toHaveAttribute(
            'aria-orientation',
            'vertical',
        );
    });

    it('writes the markdown when a box of the page is ticked', () => {
        const { onChange } = split();

        fireEvent.click(screen.getByRole('checkbox', { name: 'Task done' }));

        expect(onChange).toHaveBeenCalledWith('# Guía\n\n- [x] Probar\n');
    });

    it('draws the markdown alone, with no line to drag, until the page is asked for', async () => {
        split(false);

        expect(await editorAt(0)).toBeDefined();
        expect(screen.queryByRole('separator')).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Guía' })).toBeNull();
    });

    /** A second editor would start with the caret, the selection and the scroll of nobody. */
    it('keeps the editor it has while the page is opened and closed beside it', async () => {
        const { show } = split(false);

        await editorAt(0);

        const mounted = byPart('code-editor');

        show(true);

        expect(screen.getByRole('heading', { level: 1, name: 'Guía' })).toBeVisible();
        expect(byPart('code-editor')).toBe(mounted);

        show(false);

        expect(screen.queryByRole('heading', { name: 'Guía' })).toBeNull();
        expect(byPart('code-editor')).toBe(mounted);
        expect(await editorsIn()).toHaveLength(1);
    });
});
