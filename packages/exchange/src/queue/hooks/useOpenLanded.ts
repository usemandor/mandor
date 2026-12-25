import { useMessages } from '@mandor/i18n';
import type { ImportRow } from '@mandor/ipc';
import { bridge, fireAndForget } from '@mandor/shell';
import { useToast } from '@mandor/ui';

/** Shows a collection, or only its workspace, in the sidebar. */
export type Reveal = (workspaceId: string, collection: string | null) => void;

/**
 * Takes the person to where a document went in. The queue outlives the workspace and the origin
 * it was sent from, so a workspace that is not here any more is said instead.
 */
export function useOpenLanded(reveal: Reveal): (landed: NonNullable<ImportRow['landed']>) => void {
    const messages = useMessages('import');
    const { notify } = useToast();

    async function open({ collection, workspaceId }: NonNullable<ImportRow['landed']>) {
        const result = await bridge.workspace.list();

        if (result.ok && result.value.some(({ id }) => id === workspaceId)) {
            reveal(workspaceId, collection);

            return;
        }

        notify({ tone: 'warning', title: messages('queue.gone') });
    }

    return (landed) => {
        fireAndForget(open(landed));
    };
}
