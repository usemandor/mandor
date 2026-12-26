import { WorkspaceIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { PageHeader, PageIcon, PageTitle } from '@mandor/ui';

import { WorkspaceActions } from './WorkspaceActions.js';
import { WorkspaceDescription } from './WorkspaceDescription.js';

type WorkspaceHeaderProps = {
    canCreate: boolean;
    onNew: () => void;
};

/** The head of the workspaces page: what it is, what it holds and how one is made. */
export function WorkspaceHeader({ canCreate, onNew }: WorkspaceHeaderProps) {
    const messages = useMessages('workspace');

    return (
        <PageHeader>
            <PageIcon>
                <WorkspaceIcon size="xl" />
            </PageIcon>
            <PageTitle id="workspaces-heading">{messages('heading')}</PageTitle>
            <WorkspaceDescription />
            <WorkspaceActions canCreate={canCreate} onNew={onNew} />
        </PageHeader>
    );
}
