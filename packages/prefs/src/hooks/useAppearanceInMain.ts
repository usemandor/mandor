import type { AppearanceSource } from '@mandor/ipc';
import { bridge, fireAndForget } from '@mandor/shell';
import { useEffect } from 'react';

/**
 * Main draws what the window cannot reach: its frame, its menus, its native dialogs. It follows
 * the system unless the reader holds a theme, and the window reads the system's appearance
 * from it, so nothing but `system` is ever sent while the system picks.
 */
export function useAppearanceInMain(source: AppearanceSource): void {
    useEffect(() => {
        fireAndForget(bridge.app.configureAppearance({ source }));
    }, [source]);
}
