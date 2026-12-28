import { FolderIcon, MarkdownIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { DocNode } from '@mandor/schema';
import { ConflictMenuItem, FiledRowMenu, fireAndForget, makeFiledFolder } from '@mandor/shell';
import { MenuItem, MenuSeparator } from '@mandor/ui';

import { createDoc } from '../../lib/create-doc.js';
import { docEntity } from '../../lib/doc-entity.js';
import { docTreeView } from '../../lib/doc-tree-view.js';
import { docTree } from '../../lib/doc-tree.js';

type DocRowMenuProps = { node: DocNode; workspaceId: string };

/**
 * What a row of the tree offers: making something inside it when it is a folder, then what every
 * row of a tree offers.
 */
export function DocRowMenu({ node, workspaceId }: DocRowMenuProps) {
    const messages = useMessages('docs');
    const words = {
        options: messages('rowOptions'),
        rename: messages('rename'),
        remove: messages('delete'),
    };

    return (
        <FiledRowMenu node={node} view={docTreeView} words={words} workspaceId={workspaceId}>
            <DocClashItem node={node} workspaceId={workspaceId} />
            <CreateItems node={node} workspaceId={workspaceId} />
        </FiledRowMenu>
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
                    const name = messages('newFolder');

                    fireAndForget(makeFiledFolder(docTree, workspaceId, name, node.path));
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
