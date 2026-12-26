import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UNDO_OFFER_EVENT } from '../../src/editor/edit-step.js';
import { useUndoStep } from '../../src/hooks/useUndoStep.js';

/** Whether the element called the offer off, which is how it takes the step. */
function offered(element: HTMLElement): boolean {
    return !element.dispatchEvent(new Event(UNDO_OFFER_EVENT, { cancelable: true }));
}

afterEach(() => {
    cleanup();
});

describe('a step back asked by the Edit menu (useUndoStep)', () => {
    it('is taken only when the owner takes it, and no longer once the line is gone', () => {
        const line = document.createElement('span');
        const onUndo = vi.fn(() => false);
        const { unmount } = renderHook(() => useUndoStep({ current: line }, onUndo));

        expect(offered(line)).toBe(false);

        onUndo.mockReturnValue(true);

        expect(offered(line)).toBe(true);

        unmount();

        expect(offered(line)).toBe(false);
        expect(onUndo).toHaveBeenCalledTimes(2);
    });
});
