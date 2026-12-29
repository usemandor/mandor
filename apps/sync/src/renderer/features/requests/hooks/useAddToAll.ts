import { useMessages } from '@mandor/i18n';
import { fireAndForget, useFailureToast } from '@mandor/shell';
import { useToast } from '@mandor/ui';
import { useCallback } from 'react';

import { addShared, takeSharedOff } from '../lib/add-shared.js';
import type { CalledResponse } from '../lib/shared-calls.js';

/**
 * Puts a shared response on every request of a level, and says on how many with the way back in
 * the same notice.
 */
export function useAddToAll(): (
    workspaceId: string,
    response: CalledResponse,
    under: string,
) => void {
    const labels = useMessages('requests');
    const shell = useMessages('shell');
    const { notify } = useToast();
    const tell = useFailureToast();

    return useCallback(
        (workspaceId: string, response: CalledResponse, under: string): void => {
            const undo = async (paths: string[]): Promise<void> => {
                const result = await takeSharedOff(workspaceId, response.name, paths);

                if (!result.ok) {
                    tell(result.error.code);
                }
            };

            const add = async (): Promise<void> => {
                const result = await addShared(workspaceId, response, under);

                if (!result.ok) {
                    tell(result.error.code);

                    return;
                }

                const { paths } = result.value;

                if (paths.length === 0) {
                    return;
                }

                notify({
                    action: {
                        label: shell('undo'),
                        onSelect: () => {
                            fireAndForget(undo(paths));
                        },
                    },
                    title: labels('addedToAll', { count: paths.length }),
                    tone: 'success',
                });
            };

            fireAndForget(add());
        },
        [labels, notify, shell, tell],
    );
}
