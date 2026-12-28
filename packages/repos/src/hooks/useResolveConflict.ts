import { fireAndForget, useFailureToast } from '@mandor/shell';
import { useCallback } from 'react';

import { resolveFile } from '../lib/resolve-file.js';

/** Answers a file and says it when main refuses. */
export function useResolveConflict(): (id: string) => void {
    const notifyFailure = useFailureToast();

    return useCallback(
        (id: string): void => {
            fireAndForget(
                resolveFile(id).then((code) => {
                    if (code !== undefined) {
                        notifyFailure(code);
                    }
                }),
            );
        },
        [notifyFailure],
    );
}
