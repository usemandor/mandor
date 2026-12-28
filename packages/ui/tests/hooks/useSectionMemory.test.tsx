import { renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';

import { useSectionMemory } from '../../src/hooks/useSectionMemory.js';
import { createViewMemory } from '../../src/lib/view-memory.js';

describe('the memory of the section on screen', () => {
    it('is one for as long as the section stands, and leaving once it goes', () => {
        const tab = createViewMemory();
        const view = renderHook(() => useSectionMemory(tab, 'request:body'), {
            wrapper: StrictMode,
        });
        const first = view.result.current;

        view.rerender();

        expect(view.result.current).toBe(first);
        expect(first.leaving).toBe(false);

        view.unmount();

        expect(first.leaving).toBe(true);
        expect(tab.leaving).toBe(false);
    });
});
