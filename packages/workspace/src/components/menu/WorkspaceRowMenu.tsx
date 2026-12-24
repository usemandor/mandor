import { DeleteIcon, RenameIcon, WorkspaceIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { useDeclaredList } from '@mandor/shell';
import { IconButton, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@mandor/ui';
import { Fragment } from 'react';

import { workspacePanelActionDeclarations } from '../../panel-actions.js';

type WorkspaceRowMenuProps = {
    /** The open workspace is the one the lines the app declared act on. */
    active: boolean;
    onOpen: () => void;
    onRename: () => void;
    onDelete: () => void;
};

/**
 * What one row of the table offers: on the open workspace, what acts on it, and on the others,
 * the way into it; on every row, renaming in place and, apart, the way out.
 */
export function WorkspaceRowMenu({ active, onOpen, onRename, onDelete }: WorkspaceRowMenuProps) {
    const messages = useMessages('workspace');

    return (
        <Menu>
            <MenuTrigger>
                <IconButton icon="more-horizontal" label={messages('rowOptions')} size="sm" />
            </MenuTrigger>
            <MenuContent>
                <OpenItem active={active} onSelect={onOpen} />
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

/** Opens the workspace, under the glyph workspaces have. */
function OpenItem({ active, onSelect }: { active: boolean; onSelect: () => void }) {
    const messages = useMessages('workspace');

    if (active) {
        return null;
    }

    return (
        <>
            <MenuItem onSelect={onSelect}>
                <WorkspaceIcon />
                {messages('open')}
            </MenuItem>
            <MenuSeparator />
        </>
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
