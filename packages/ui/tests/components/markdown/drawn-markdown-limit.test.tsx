import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    drawnMarkdownLimit,
    setDrawnMarkdownLimit,
    watchDrawnMarkdownLimit,
} from '../../../src/components/markdown/drawn-markdown-limit.js';
import { MarkdownTree } from '../../../src/components/markdown/MarkdownTree.js';

const SHIPPED = 256 * 1024;

afterEach(() => {
    cleanup();
    setDrawnMarkdownLimit(SHIPPED);
});

describe('how much text is drawn as markdown', () => {
    it('tells whoever watches, once for each size that differs', () => {
        const listener = vi.fn();
        const stop = watchDrawnMarkdownLimit(listener);

        setDrawnMarkdownLimit(SHIPPED);
        setDrawnMarkdownLimit(2 * SHIPPED);
        stop();
        setDrawnMarkdownLimit(SHIPPED);

        expect(listener).toHaveBeenCalledOnce();
        expect(drawnMarkdownLimit()).toBe(SHIPPED);
    });

    it('draws a doc that is already open once the size reaches it', () => {
        const doc = `# Title\n\n${'a'.repeat(SHIPPED)}`;
        const { container } = render(<MarkdownTree value={doc} />);

        expect(container.querySelector('h1')).toBeNull();

        act(() => {
            setDrawnMarkdownLimit(2 * SHIPPED);
        });

        expect(container.querySelector('h1')).toHaveTextContent('Title');
    });
});
