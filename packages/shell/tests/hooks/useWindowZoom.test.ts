import { windowBridge } from '@mandor/ipc/testing';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useWindowZoom } from '../../src/hooks/useWindowZoom.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('useWindowZoom', () => {
    it('reads where the window stands, follows it and lets go of it', async () => {
        let tell: (push: { percent: number; reset: boolean }) => void = () => undefined;
        const stop = vi.fn();

        vi.spyOn(windowBridge().window, 'zoom').mockResolvedValue({
            ok: true,
            value: { percent: 144 },
        });
        vi.spyOn(windowBridge().window, 'onZoomed').mockImplementation((handler) => {
            tell = handler;

            return stop;
        });

        const view = renderHook(() => useWindowZoom());

        await waitFor(() => {
            expect(view.result.current).toBe(144);
        });

        act(() => {
            tell({ percent: 83, reset: false });
        });

        expect(view.result.current).toBe(83);

        view.unmount();

        expect(stop).toHaveBeenCalledOnce();
    });
});
