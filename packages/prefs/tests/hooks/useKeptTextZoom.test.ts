import { windowBridge } from '@mandor/ipc/testing';
import { setTextZoom, watchTextZoom } from '@mandor/ui';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useKeptTextZoom } from '../../src/hooks/useKeptTextZoom.js';
import { readTextZoom, writeTextZoom } from '../../src/text-zoom-storage.js';

function open(wheel: boolean) {
    return renderHook(
        (allowed: boolean) => {
            useKeptTextZoom(allowed);
        },
        { initialProps: wheel },
    );
}

afterEach(() => {
    setTextZoom(0);
    window.localStorage.clear();
    vi.restoreAllMocks();
});

describe('the size of the text across openings', () => {
    it('comes back as the reader left it and is kept at every change', () => {
        writeTextZoom(2);

        const heard = vi.fn();
        const stop = watchTextZoom(heard);
        const view = open(true);

        expect(heard).toHaveBeenCalledWith(2);
        stop();

        setTextZoom(3);

        expect(readTextZoom()).toBe(3);

        view.unmount();
        setTextZoom(1);

        expect(readTextZoom()).toBe(3);
    });

    it('goes back to the size of the app, kept too, when the wheel stops zooming', () => {
        writeTextZoom(2);

        const view = open(true);

        view.rerender(false);

        expect(readTextZoom()).toBe(0);
    });

    it('goes back to the size of the app with the zero of the zoom of the window', () => {
        let tell: (push: { percent: number; reset: boolean }) => void = () => undefined;
        const stop = vi.fn();

        vi.spyOn(windowBridge().window, 'onZoomed').mockImplementation((handler) => {
            tell = handler;

            return stop;
        });
        writeTextZoom(2);

        const view = open(true);

        tell({ percent: 120, reset: false });

        expect(readTextZoom()).toBe(2);

        tell({ percent: 100, reset: true });

        expect(readTextZoom()).toBe(0);

        view.unmount();

        expect(stop).toHaveBeenCalledOnce();
    });
});
