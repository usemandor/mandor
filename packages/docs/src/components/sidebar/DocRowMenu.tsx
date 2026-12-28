import { DeleteIcon, FolderIcon, MarkdownIcon, RenameIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { DocNode } from '@mandor/schema';
import { actedPaths, ConflictMenuItem, fireAndForget, PinMenuItem } from '@mandor/shell';
import { IconButton, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@mandor/ui';

import { docsStore } from '../../docs-store.js';
import { createDoc } from '../../lib/create-doc.js';
import { createDocFolder } from '../../lib/create-doc-folder.js';
import { docEntity } from '../../lib/doc-entity.js';
import { isCopy } from '../../lib/doc-nodes.js';
import { docPinKey } from '../../lib/doc-pins.js';

type DocRowMenuProps = { node: DocNode; workspaceId: string };

/**
 * What a row of the tree offers: making something inside it when it is a folder, renaming it in
 * place and deleting it, after one question. A doc is opened by pressing the row.
 */
export function DocRowMenu({ node, workspaceId }: DocRowMenuProps) {
    const messages = useMessages('docs');

    return (
        <span
            data-part="doc-row-menu"
            onClick={(event) => {
                event.stopPropagation();
            }}
            role="presentation"
        >
            <Menu>
                <MenuTrigger>
                    <IconButton
                        icon="more-horizontal"
                        label={messages('rowOptions')}
                        size="sm"
                        tabIndex={-1}
                    />
                </MenuTrigger>
                <MenuContent>
                    <DocClashItem node={node} workspaceId={workspaceId} />
                    <CreateItems node={node} workspaceId={workspaceId} />
                    <PinItem node={node} workspaceId={workspaceId} />
                    <RenameItem node={node} />
                    <MenuItem
                        onSelect={() => {
                            const { selected, setDeleting } = docsStore.getState();

                            setDeleting(actedPaths(selected, node.path));
                        }}
                    >
                        <DeleteIcon />
                        {messages('delete')}
                    </MenuItem>
                </MenuContent>
            </Menu>
        </span>
    );
}

/** A doc nothing could be read from has no name to be told by. */
function PinItem({ node, workspaceId }: DocRowMenuProps) {
    const shellWords = useMessages('shell');
    const pinKey = docPinKey(node);

    if (pinKey === null) {
        return null;
    }

    return (
        <PinMenuItem
            area="docs"
            name={node.title === '' ? shellWords('untitled') : node.title}
            pinKey={pinKey}
            workspaceId={workspaceId}
        />
    );
}

/** A copy has no name of its own to give: its title would go to the other file. */
function RenameItem({ node }: { node: DocNode }) {
    const messages = useMessages('docs');

    if (isCopy(node)) {
        return null;
    }

    return (
        <>
            <MenuItem
                onSelect={() => {
                    docsStore.getState().setRenaming(node.path);
                }}
            >
                <RenameIcon />
                {messages('rename')}
            </MenuItem>
            <MenuSeparator />
        </>
    );
}

function CreateItems({ node, workspaceId }: DocRowMenuProps) {
    const messages = useMessages('docs');

    if (node.kind !== 'folder') {
        return null;
    }

    return (
        <>
            <MenuItem
                onSelect={() => {
                    fireAndForget(createDocFolder(workspaceId, messages('newFolder'), node.path));
                }}
            >
                <FolderIcon />
                {messages('newFolder')}
            </MenuItem>
            <MenuItem
                onSelect={() => {
                    fireAndForget(createDoc(workspaceId, messages('newDoc'), node.path));
                }}
            >
                <MarkdownIcon />
                {messages('newDoc')}
            </MenuItem>
            <MenuSeparator />
        </>
    );
}

function DocClashItem({ node, workspaceId }: DocRowMenuProps) {
    if (node.kind !== 'doc') {
        return null;
    }

    return <ConflictMenuItem entity={docEntity(workspaceId, node.name)} />;
}
