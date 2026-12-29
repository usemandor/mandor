import { useMessages } from '@mandor/i18n';
import { MarkdownIcon } from '@mandor/icons';
import type { DocNode } from '@mandor/schema';
import { AddFolderItem, AddMenu, fireAndForget, makeFiledFolder } from '@mandor/shell';
import { MenuItem, useRowTabIndex } from '@mandor/ui';

import { createDoc } from '../../lib/create-doc.js';
import { docTree } from '../../lib/doc-tree.js';

type DocRowAddProps = { node: DocNode; workspaceId: string };

/** The add of a folder of docs; a doc holds nothing, so its line has none. */
export function DocRowAdd({ node, workspaceId }: DocRowAddProps) {
    const messages = useMessages('docs');
    const tabIndex = useRowTabIndex();

    if (node.kind !== 'folder') {
        return null;
    }

    return (
        <AddMenu tabIndex={tabIndex}>
            <MenuItem
                onSelect={() => {
                    fireAndForget(createDoc(workspaceId, messages('newDoc'), node.path));
                }}
            >
                <MarkdownIcon />
                {messages('document')}
            </MenuItem>
            <AddFolderItem
                onSelect={() => {
                    const name = messages('newFolder');

                    fireAndForget(makeFiledFolder(docTree, workspaceId, name, node.path));
                }}
            />
        </AddMenu>
    );
}
