import { useMessages } from '@mandor/i18n';
import { useShellStore } from '@mandor/shell';
import { PageDescription } from '@mandor/ui';

/** The sentence of the workspaces page names their origin; between two origins there is none. */
export function WorkspaceDescription() {
    const messages = useMessages('workspace');
    const origin = useShellStore((state) =>
        state.origins.find((each) => each.id === state.activeOriginId),
    );

    if (origin === undefined) {
        return null;
    }

    return <PageDescription>{messages('subtitle', { name: origin.name })}</PageDescription>;
}
