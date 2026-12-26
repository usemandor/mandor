import { act, renderHook } from '@testing-library/react';
import { StrictMode, type PropsWithChildren } from 'react';
import { describe, expect, it } from 'vitest';

import { useRemembered } from '../../src/hooks/useRemembered.js';
import { ViewMemoryContext } from '../../src/lib/view-memory-context.js';
import { createViewMemory, type ViewMemory } from '../../src/lib/view-memory.js';

function within(memory: ViewMemory) {
    return function Wrapper({ children }: PropsWithChildren) {
        return (
            <StrictMode>
                <ViewMemoryContext value={memory}>{children}</ViewMemoryContext>
            </StrictMode>
        );
    };
}

describe('useRemembered', () => {
    it('changes like a state, by value or from the one before', () => {
        const { result } = renderHook(() => useRemembered('split', 50));

        act(() => {
            result.current[1](30);
        });
        act(() => {
            result.current[1]((previous) => previous + 1);
        });

        expect(result.current[0]).toBe(31);
    });

    it('comes back with what it held once its view was on the way off screen', async () => {
        const memory = createViewMemory();
        const first = renderHook(() => useRemembered('split', 50), { wrapper: within(memory) });

        act(() => {
            first.result.current[1](30);
        });
        memory.leave(true);
        first.unmount();
        await act(() => Promise.resolve());
        memory.arrive();

        const again = renderHook(() => useRemembered('split', 50), { wrapper: within(memory) });

        expect(again.result.current[0]).toBe(30);
    });

    it('starts over when it was unmounted with its view still on screen', async () => {
        const memory = createViewMemory();
        const first = renderHook(() => useRemembered('split', 50), { wrapper: within(memory) });

        act(() => {
            first.result.current[1](30);
        });
        first.unmount();
        await act(() => Promise.resolve());

        const again = renderHook(() => useRemembered('split', 50), { wrapper: within(memory) });

        expect(again.result.current[0]).toBe(50);
    });

    /** The answer of a request made before the tab went away arrives to the view drawn after. */
    it('draws what a writer already gone writes', () => {
        const memory = createViewMemory();
        const first = renderHook(() => useRemembered('answer', 'none'), {
            wrapper: within(memory),
        });
        const write = first.result.current[1];

        memory.leave(true);
        first.unmount();
        memory.arrive();

        const again = renderHook(() => useRemembered('answer', 'none'), {
            wrapper: within(memory),
        });

        act(() => {
            write('came');
        });

        expect(again.result.current[0]).toBe('came');
    });

    it('may be adjusted while its component draws', () => {
        const { rerender, result } = renderHook(
            ({ source }: { source: string }) => {
                const [seen, setSeen] = useRemembered('seen', source);

                if (seen !== source) {
                    setSeen(source);
                }

                return seen;
            },
            { initialProps: { source: 'a' } },
        );

        rerender({ source: 'b' });

        expect(result.current).toBe('b');
    });
});
