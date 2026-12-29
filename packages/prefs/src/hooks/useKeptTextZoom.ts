import { setTextZoom, watchTextZoom } from '@mandor/ui';
import { useLayoutEffect } from 'react';

import { readTextZoom, writeTextZoom } from '../text-zoom-storage.js';

/**
 * The size the reader left the text at comes back with the window, before its first paint, and
 * is kept at every change. It belongs to the window for as long as it is open: deps stay empty.
 */
export function useKeptTextZoom(): void {
    useLayoutEffect(() => {
        setTextZoom(readTextZoom());

        return watchTextZoom(writeTextZoom);
    }, []);
}
