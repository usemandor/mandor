import { renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { describe, expect, it } from 'vitest';

import { useRememberedRef } from '../../src/hooks/useRememberedRef.js';
import { ViewMemoryContext } from '../../src/lib/view-memory-context.js';
import { createViewMemory, type ViewMemory } from '../../src/lib/view-memory.js';

function within(memory: ViewMemory) {
    return function Wrapper({ children }: PropsWithChildren) {
        return <ViewMemoryContext value={memory}>{children}</ViewMemoryContext>;
    };
}

describe('useRememberedRef', () => {
    it('reads what was written without drawing again', () => {
        let draws = 0;
        const { result } = renderHook(() => {
            draws += 1;

            return useRememberedRef('pasted', 'nothing');
        });

        result.current.current = 'curl';

        expect(result.current.current).toBe('curl');
        expect(draws).toBe(1);
    });

    it('comes back with what it held once its view was on the way off screen', () => {
        const memory = createViewMemory();
        const first = renderHook(() => useRememberedRef('pasted', 'nothing'), {
            wrapper: within(memory),
        });

        first.result.current.current = 'curl';
        memory.leave(true);
        first.unmount();
        memory.arrive();

        const again = renderHook(() => useRememberedRef('pasted', 'nothing'), {
            wrapper: within(memory),
        });

        expect(again.result.current.current).toBe('curl');
    });
});
