import { useMessages } from '@mandor/i18n';
import { useShellStore } from '@mandor/shell';
import { PageCount } from '@mandor/ui';

type WorkspaceCountProps = {
    /** How many the filter leaves on screen. */
    shown: number;
    total: number;
};

/** How many workspaces the active origin has, and how many of them are on screen. */
export function WorkspaceCount({ shown, total }: WorkspaceCountProps) {
    const messages = useMessages('workspace');
    const name = useShellStore(
        (state) => state.origins.find((each) => each.id === state.activeOriginId)?.name,
    );

    if (name === undefined) {
        return null;
    }

    const key = shown < total ? 'countShown' : 'count';

    return <PageCount>{messages(key, { count: total, shown, name })}</PageCount>;
}
