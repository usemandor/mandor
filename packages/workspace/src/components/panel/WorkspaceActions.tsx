import { AddIcon, HistoryIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { openChanges, useDeclaredList } from '@mandor/shell';
import { Button, PageActions } from '@mandor/ui';
import { Fragment } from 'react';

import { workspaceListActionDeclarations } from '../../list-actions.js';

type WorkspaceActionsProps = {
    /** Without an origin there is nowhere to write, so the way in waits for one. */
    canCreate: boolean;
    onNew: () => void;
};

/**
 * The actions of the workspaces page, on its head: what the app declared that makes a workspace,
 * and the way one is born. They make one; what acts on one stands in the menu of its row.
 */
export function WorkspaceActions({ canCreate, onNew }: WorkspaceActionsProps) {
    const messages = useMessages('workspace');
    const makers = useDeclaredList(workspaceListActionDeclarations);

    return (
        <PageActions>
            <Button
                onClick={() => {
                    openChanges();
                }}
            >
                <HistoryIcon size="sm" />
                {messages('changes')}
            </Button>
            {makers.map((action) => (
                <Fragment key={action.id}>{action.content}</Fragment>
            ))}
            <Button disabled={!canCreate} onClick={onNew} variant="primary">
                <AddIcon size="sm" />
                {messages('newWorkspace')}
            </Button>
        </PageActions>
    );
}
