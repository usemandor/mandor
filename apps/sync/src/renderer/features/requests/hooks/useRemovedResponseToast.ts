import { folderSettingsNow } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import type { ResponseExample } from '@mandor/schema';
import { useToast } from '@mandor/ui';

import { withResponseBack, type ResponsesChange } from '../lib/folder-responses.js';

/** One answer of a level that was just deleted, and how its tab shows a change. */
type Removed = {
    at: number;
    response: ResponseExample;
    show: (change: ResponsesChange) => void;
};

/**
 * Tells that a shared answer was deleted, with the way back. It goes back into the list as it
 * stands by then, so what was written in between stays.
 */
export function useRemovedResponseToast(): (
    workspaceId: string,
    path: string,
    removed: Removed,
) => void {
    const messages = useMessages('requests');
    const words = useMessages('shell');
    const { notify } = useToast();

    return (workspaceId, path, { at, response, show }) => {
        notify({
            title: messages('folderResponseDeleted'),
            detail: response.name,
            tone: 'removed',
            action: {
                label: words('undo'),
                onSelect: () => {
                    const now = folderSettingsNow(workspaceId, path)?.responses ?? [];

                    show(withResponseBack(now, response, at));
                },
            },
        });
    };
}
