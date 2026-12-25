import { bridge, fireAndForget, useFailureToast } from '@mandor/shell';

import { exportRunStore } from '../export-run-store.js';
import { retryExport } from '../lib/follow-export.js';

/** What the card of an export asks of main; a refusal to stop is told as a notice. */
export function useExportRunActions(): {
    discard: () => void;
    retry: () => void;
    stop: () => void;
} {
    const fail = useFailureToast();

    async function stop(): Promise<void> {
        const result = await bridge.export.stop();

        if (!result.ok) {
            fail(result.error.code);
        }
    }

    return {
        discard: () => {
            exportRunStore.getState().clear();
            // Main lets go of what it kept to write it again.
            fireAndForget(stop());
        },
        retry: () => {
            fireAndForget(retryExport());
        },
        stop: () => {
            fireAndForget(stop());
        },
    };
}
