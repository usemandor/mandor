import { DeleteIcon, RenameIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { useDeclaredList } from '@mandor/shell';
import { IconButton, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@mandor/ui';
import { Fragment } from 'react';

import { workspacePanelActionDeclarations } from '../../panel-actions.js';

type WorkspaceRowMenuProps = {
    /** The open workspace is the one the lines the app declared act on. */
    active: boolean;
    onRename: () => void;
    onDelete: () => void;
};

/**
 * What the menu of one workspace offers: on the open one, what acts on it; on every one, renaming
 * in place and, apart, the way out. The way into another is a button of its entry.
 */
export function WorkspaceRowMenu({ active, onRename, onDelete }: WorkspaceRowMenuProps) {
    const messages = useMessages('workspace');

    return (
        <Menu>
            <MenuTrigger>
                <IconButton icon="more-horizontal" label={messages('rowOptions')} size="sm" />
            </MenuTrigger>
            <MenuContent>
                <OpenWorkspaceLines active={active} />
                <MenuItem onSelect={onRename}>
                    <RenameIcon />
                    {messages('rename')}
                </MenuItem>
                <MenuSeparator />
                <MenuItem onSelect={onDelete}>
                    <DeleteIcon />
                    {messages('deleteAction')}
                </MenuItem>
            </MenuContent>
        </Menu>
    );
}

/** The lines the app declared for the open workspace —importing and the rest are its own. */
function OpenWorkspaceLines({ active }: Pick<WorkspaceRowMenuProps, 'active'>) {
    const actions = useDeclaredList(workspacePanelActionDeclarations);

    if (!active || actions.length === 0) {
        return null;
    }

    return (
        <>
            {actions.map((action) => (
                <Fragment key={action.id}>{action.content}</Fragment>
            ))}
            <MenuSeparator />
        </>
    );
}
