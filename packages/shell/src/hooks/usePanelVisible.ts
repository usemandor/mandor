import type { DockviewPanelApi } from 'dockview';
import { useCallback, useSyncExternalStore } from 'react';

type PanelVisibility = Pick<DockviewPanelApi, 'isVisible' | 'onDidVisibilityChange'>;

/** Whether the panel is on screen: false for a tab another covers and for a group maximized away. */
export function usePanelVisible(api: PanelVisibility): boolean {
    const subscribe = useCallback(
        (changed: () => void) => {
            const listening = api.onDidVisibilityChange(changed);

            return () => {
                listening.dispose();
            };
        },
        [api],
    );

    return useSyncExternalStore(subscribe, () => api.isVisible);
}
