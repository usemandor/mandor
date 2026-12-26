import type { ResourceUri } from '@mandor/schema';
import { fireAndForget, useFailureToast } from '@mandor/shell';
import { useCallback } from 'react';

import { activityStore } from '../../../activity/activity-store.js';
import { selectActivityFor } from '../../../activity/select-activity-for.js';
import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionsStore } from '../connections-store.js';
import { exportActivity } from '../lib/export-activity.js';
import { timelineWithFault } from '../lib/timeline-with-fault.js';
import { selectFaultFor } from '../selectors.js';

/**
 * The action the head of the timeline runs to write its entries out of the app. The channel is
 * the panel's to call — the bridge is read once, by the app — and the answer comes back
 * here: a failed write becomes a toast, a closed dialog stays silent. The entries are the
 * timeline as it stands at the moment of the click, with what had not been drawn yet.
 */
export function useActivityExport(connectionId: string, resource: ResourceUri): () => void {
    const fail = useFailureToast();

    return useCallback((): void => {
        activityStore.getState().flushActivity();

        const entries = timelineWithFault(
            selectActivityFor(resource)(activityStore.getState()),
            selectFaultFor(connectionId)(connectionsStore.getState()),
        );

        fireAndForget(
            exportActivity(entries, asyncBridge.export.jsonl).then((code) => {
                if (code !== null) {
                    fail(code);
                }
            }),
        );
    }, [connectionId, resource, fail]);
}
