import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useSystemFonts } from '../../src/hooks/useSystemFonts.js';

afterEach(() => {
    delete window.queryLocalFonts;
});

describe('the fonts of the machine while a list is open', () => {
    it('asks on mount and says which have a fixed width when asked to', async () => {
        window.queryLocalFonts = () => Promise.resolve([{ family: 'Consolas' }]);

        const view = renderHook(() => useSystemFonts(true));

        await act(async () => {
            await new Promise((resume) => setTimeout(resume, 0));
        });

        expect(view.result.current?.families).toEqual(['Consolas']);
        // Nothing lays out here, so every family measures alike.
        expect(view.result.current?.fixed).toEqual(new Set(['Consolas']));
        expect(view.result.current?.measuring).toBe(false);
    });

    it('measures nothing for a single list', async () => {
        window.queryLocalFonts = () => Promise.resolve([{ family: 'Consolas' }]);

        const view = renderHook(() => useSystemFonts(false));

        await act(() => Promise.resolve());

        expect(view.result.current).toEqual({
            families: ['Consolas'],
            fixed: new Set(),
            measuring: false,
        });
    });

    it('drops an answer that arrives after the list closed', async () => {
        const gate = Promise.withResolvers<{ family: string }[]>();

        window.queryLocalFonts = () => gate.promise;

        const view = renderHook(() => useSystemFonts(false));

        view.unmount();
        await act(() => {
            gate.resolve([{ family: 'Consolas' }]);

            return Promise.resolve();
        });

        expect(view.result.current).toBeUndefined();
    });
});
