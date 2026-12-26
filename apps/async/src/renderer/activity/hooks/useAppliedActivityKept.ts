import { usePreferenceValue } from '@mandor/prefs';
import { MIB_BYTES } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import { useLayoutEffect } from 'react';

import { asyncBridge } from '../../app/async-bridge.js';
import { activityKept } from '../activity-kept.js';
import { activityStore } from '../activity-store.js';

/**
 * Keeps every timeline of the window to the count and the weight the person chose, and tells main
 * the weight, which cuts its batches there. A lower one is felt at once: what lies past it goes
 * now, not at the next frame of each connection.
 */
export function useAppliedActivityKept(): void {
    const entries = Number(usePreferenceValue('activity.maxEntries'));
    const maxMb = Number(usePreferenceValue('activity.maxMb'));

    useLayoutEffect(() => {
        activityKept.setState({ entries, bytes: maxMb * MIB_BYTES });
        activityStore.getState().trimActivity();
        fireAndForget(asyncBridge.ws.configureActivity({ maxMb }));

        return () => {
            activityKept.setState(activityKept.getInitialState());
        };
    }, [entries, maxMb]);
}
