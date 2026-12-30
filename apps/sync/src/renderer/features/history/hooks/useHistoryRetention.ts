import { usePreferenceValue } from '@mandor/prefs';
import { fireAndForget, useShellStore } from '@mandor/shell';
import { useEffect } from 'react';

import { syncBridge } from '../../../app/sync-bridge.js';

/**
 * Tells main how much of the history to keep. Main writes the sends and prunes them, but the
 * settings live in the window: it hears them at start, at every change and in every origin the
 * window goes into, and holds the open one to them there and then.
 */
export function useHistoryRetention(): void {
    const maxEntries = Number(usePreferenceValue('history.maxEntries'));
    const maxAgeDays = Number(usePreferenceValue('history.maxAgeDays'));
    const maxBodyMb = Number(usePreferenceValue('history.maxBodyMb'));
    const originId = useShellStore((state) => state.activeOriginId);

    useEffect(() => {
        fireAndForget(syncBridge.history.configure({ maxAgeDays, maxBodyMb, maxEntries }));
    }, [maxAgeDays, maxBodyMb, maxEntries, originId]);
}
