import { shellStore } from '@mandor/shell';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { useDocTabView } from '../src/hooks/useDocTabView.js';
import { sideOfText } from '../src/lib/side-of-text.js';

const README = 'mandor://local-apis/events/doc/readme.md';

function viewOf(tabId: string, text: string | undefined) {
    return renderHook(() => useDocTabView(README, tabId, text));
}

beforeEach(() => {
    shellStore.getState().reset();
});

describe('which side of a doc a tab is showing', () => {
    /** Nobody has said anything, so the text says: something written is something to read. */
    it('reads a doc that has text and writes one that is empty', () => {
        expect(sideOfText('# Readme')).toBe('read');
        expect(sideOfText('')).toBe('write');
    });

    it('opens one pane, on the side the text asks for, and writes it down', () => {
        const { result } = viewOf('doc-1', '');

        expect(result.current[0]).toEqual({ mode: 'write', preview: false });
        expect(shellStore.getState().sections).toEqual({
            [`${README} doc-side doc-1`]: 'write',
        });
    });

    it('settles nothing before the text lands', () => {
        viewOf('doc-1', undefined);

        expect(shellStore.getState().sections).toEqual({});
    });

    /** The first letter typed into an empty doc must not turn the tab into the page. */
    it('is not settled again by the text that was typed into it', () => {
        const hook = renderHook(({ text }) => useDocTabView(README, 'doc-1', text), {
            initialProps: { text: '' },
        });

        hook.rerender({ text: '# Readme' });

        expect(hook.result.current[0].mode).toBe('write');
    });
});

describe('the view of one tab', () => {
    it('changes the part it was given and leaves the rest of the tab alone', () => {
        const { result } = viewOf('doc-1', '');

        act(() => {
            result.current[1]({ preview: true });
        });

        expect(result.current[0]).toEqual({ mode: 'write', preview: true });

        act(() => {
            result.current[1]({ mode: 'read' });
        });

        expect(result.current[0]).toEqual({ mode: 'read', preview: true });

        act(() => {
            result.current[1]({ preview: false });
        });

        expect(result.current[0]).toEqual({ mode: 'read', preview: false });
    });

    /** The same doc open twice is read in one group while it is written in the other. */
    it('is each tab its own, and comes back when the tab is drawn again', () => {
        const first = viewOf('doc-1', '# Readme');

        act(() => {
            first.result.current[1]({ mode: 'write' });
        });
        first.unmount();

        expect(viewOf('doc-2', '# Readme').result.current[0].mode).toBe('read');
        expect(viewOf('doc-1', '# Readme').result.current[0].mode).toBe('write');
    });
});
