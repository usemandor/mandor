import { useMessages } from '@mandor/i18n';
import { DeleteIcon, RenameIcon } from '@mandor/icons';
import {
    IconButton,
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
    useRowTabIndex,
} from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import type { FiledNode } from '../../filed-tree/filed-node.js';
import type { FiledView } from '../../filed-tree/filed-view.js';
import { actedPaths } from '../../tree/acted-paths.js';
import { PinMenuItem } from '../pins/PinMenuItem.js';

/** What the items every row menu has are called, in the words of the feature. */
type FiledMenuWords = { options: string; rename: string; remove: string };

type FiledRowMenuProps<N> = PropsWithChildren<{
    view: FiledView<N>;
    workspaceId: string;
    node: N;
    words: FiledMenuWords;
}>;

/**
 * What a row of a tree offers: what the feature writes inside, then pinning it, renaming it in
 * place and deleting it after one question. A leaf is opened by pressing the row.
 */
export function FiledRowMenu<N extends FiledNode<N>>({
    view,
    workspaceId,
    node,
    words,
    children,
}: FiledRowMenuProps<N>) {
    const tabIndex = useRowTabIndex();

    return (
        <span
            data-part="filed-row-menu"
            onClick={(event) => {
                event.stopPropagation();
            }}
            role="presentation"
        >
            <Menu>
                <MenuTrigger>
                    <IconButton
                        icon="more-horizontal"
                        label={words.options}
                        size="sm"
                        tabIndex={tabIndex}
                    />
                </MenuTrigger>
                <MenuContent>
                    {children}
                    <FiledPinItem node={node} view={view} workspaceId={workspaceId} />
                    <FiledRenameItem label={words.rename} node={node} view={view} />
                    <MenuItem
                        onSelect={() => {
                            const { selected, setDeleting } = view.tree.store.getState();

                            setDeleting(actedPaths(selected, node.path));
                        }}
                    >
                        <DeleteIcon />
                        {words.remove}
                    </MenuItem>
                </MenuContent>
            </Menu>
        </span>
    );
}

/** A line nothing could be read from has no name to be told by. */
function FiledPinItem<N extends FiledNode<N>>({
    view,
    workspaceId,
    node,
}: {
    view: FiledView<N>;
    workspaceId: string;
    node: N;
}) {
    const shellWords = useMessages('shell');
    const pinKey = view.tree.pinKey(node);

    if (pinKey === null) {
        return null;
    }

    return (
        <PinMenuItem
            area={view.tree.area}
            name={node.title === '' ? shellWords('untitled') : node.title}
            pinKey={pinKey}
            workspaceId={workspaceId}
        />
    );
}

function FiledRenameItem<N extends FiledNode<N>>({
    view,
    node,
    label,
}: {
    view: FiledView<N>;
    node: N;
    label: string;
}) {
    if (!view.renamable(node)) {
        return null;
    }

    return (
        <>
            <MenuItem
                onSelect={() => {
                    view.tree.store.getState().setRenaming(node.path);
                }}
            >
                <RenameIcon />
                {label}
            </MenuItem>
            <MenuSeparator />
        </>
    );
}
