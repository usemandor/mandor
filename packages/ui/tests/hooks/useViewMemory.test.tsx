import { renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { describe, expect, it } from 'vitest';

import { useViewMemory } from '../../src/hooks/useViewMemory.js';
import { ViewMemoryContext } from '../../src/lib/view-memory-context.js';
import { createViewMemory } from '../../src/lib/view-memory.js';

describe('useViewMemory', () => {
    it('gives the memory the tree is drawn in', () => {
        const provided = createViewMemory();
        const { result } = renderHook(() => useViewMemory(), {
            wrapper: ({ children }: PropsWithChildren) => (
                <ViewMemoryContext value={provided}>{children}</ViewMemoryContext>
            ),
        });

        expect(result.current).toBe(provided);
    });

    it('gives a memory of its own, the same on every draw, outside of one', () => {
        const { rerender, result } = renderHook(() => useViewMemory());
        const own = result.current;

        rerender();

        expect(result.current).toBe(own);
    });
});
