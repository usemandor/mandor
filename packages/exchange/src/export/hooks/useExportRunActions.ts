import type { Empty, Result } from '@mandor/ipc';
import { bridge, fireAndForget, useFailureToast } from '@mandor/shell';

import { exportRunStore } from '../export-run-store.js';
import { retryExport } from '../lib/follow-export.js';

/** What the card of an export asks of main; a refusal is told as a notice. */
export function useExportRunActions(): {
    discard: () => void;
    retry: () => void;
    stop: () => void;
} {
    const fail = useFailureToast();

    async function told(asked: Promise<Result<Empty | object> | null>): Promise<void> {
        const result = await asked;

        if (result !== null && !result.ok) {
            fail(result.error.code);
        }
    }

    return {
        discard: () => {
            exportRunStore.getState().clear();
            // Main lets go of what it kept to write it again.
            fireAndForget(told(bridge.export.stop()));
        },
        retry: () => {
            fireAndForget(told(retryExport()));
        },
        stop: () => {
            fireAndForget(told(bridge.export.stop()));
        },
    };
}
