import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { ChoiceNode } from '../../src/choice/lib/choice-state.js';
import { useExportMarks } from '../../src/export/hooks/useExportMarks.js';

function node(id: string, children: ChoiceNode[] = [], reason?: string): ChoiceNode {
    return { children, icon: null, id, label: id, reason };
}

const TOP = node('top', [node('a'), node('b')]);
const WITHOUT_B = node('top', [node('a'), node('b', [], 'no')]);

describe('the marks of an export', () => {
    it('keeps what a format cannot carry as it was, whatever is marked in it', () => {
        const { result } = renderHook(() => useExportMarks());

        act(() => {
            result.current.mark(TOP, new Set(['a']));
        });
        act(() => {
            result.current.mark(WITHOUT_B, new Set(['a']));
        });

        expect([...result.current.out]).toEqual(['b']);
    });

    it('unmarks what starts out only once, and forgets it all when it starts over', () => {
        const { result } = renderHook(() => useExportMarks());

        act(() => {
            result.current.offer(['b']);
        });
        act(() => {
            result.current.mark(TOP, new Set(['a', 'b']));
        });
        act(() => {
            result.current.offer(['b']);
        });

        expect(result.current.out.size).toBe(0);

        act(() => {
            result.current.mark(TOP, new Set());
        });
        act(() => {
            result.current.reset();
        });

        expect(result.current.out.size).toBe(0);
    });
});
