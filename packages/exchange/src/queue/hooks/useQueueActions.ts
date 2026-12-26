import type { Empty, Result } from '@mandor/ipc';
import { bridge, fireAndForget, useFailureToast } from '@mandor/shell';

import { forgetRows } from '../lib/forget-rows.js';

const FINISHED = new Set(['done', 'failed'] as const);

/** What the card asks of main; a refusal is told as a notice. */
export function useQueueActions(): {
    discard: () => void;
    retry: (id: string) => void;
    stop: () => void;
} {
    const fail = useFailureToast();

    async function told(asked: Promise<Result<Empty>>): Promise<void> {
        const result = await asked;

        if (!result.ok) {
            fail(result.error.code);
        }
    }

    return {
        discard: () => {
            fireAndForget(forgetRows(FINISHED));
        },
        retry: (id) => {
            fireAndForget(told(bridge.import.retry({ id })));
        },
        stop: () => {
            fireAndForget(told(bridge.import.stop()));
        },
    };
}
