import { setTextZoom, watchTextZoom } from '@mandor/ui';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useKeptTextZoom } from '../../src/hooks/useKeptTextZoom.js';
import { readTextZoom, writeTextZoom } from '../../src/text-zoom-storage.js';

afterEach(() => {
    setTextZoom(0);
    window.localStorage.clear();
});

describe('the size of the text across openings', () => {
    it('comes back as the reader left it and is kept at every change', () => {
        writeTextZoom(2);

        const heard = vi.fn();
        const stop = watchTextZoom(heard);
        const view = renderHook(() => {
            useKeptTextZoom();
        });

        expect(heard).toHaveBeenCalledWith(2);
        stop();

        setTextZoom(3);

        expect(readTextZoom()).toBe(3);

        view.unmount();
        setTextZoom(1);

        expect(readTextZoom()).toBe(3);
    });
});
