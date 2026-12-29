import { bridge } from '@mandor/shell';
import { setTextZoom, setWheelZoom, watchTextZoom } from '@mandor/ui';
import { useEffect, useLayoutEffect } from 'react';

import { readTextZoom, writeTextZoom } from '../text-zoom-storage.js';

/**
 * The size the reader left the text at comes back with the window, before its first paint, and
 * is kept at every change. It belongs to the window for as long as it is open: deps stay empty.
 * Whether the wheel may move it is applied after it came back, so with the wheel off the text
 * opens at the size of the app. The zero of the zoom keys is heard by main, which says so here.
 */
export function useKeptTextZoom(wheel: boolean): void {
    useLayoutEffect(() => {
        setTextZoom(readTextZoom());

        return watchTextZoom(writeTextZoom);
    }, []);

    useLayoutEffect(() => {
        setWheelZoom(wheel);
    }, [wheel]);

    useEffect(
        () =>
            bridge.window.onZoomed(({ reset }) => {
                if (reset) {
                    setTextZoom(0);
                }
            }),
        [],
    );
}
