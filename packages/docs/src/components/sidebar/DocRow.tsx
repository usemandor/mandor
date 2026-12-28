import { FolderIcon, MarkdownIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { DocNode } from '@mandor/schema';
import { EntityConflictMark, fireAndForget, PinMark, treeItemMode } from '@mandor/shell';
import { InlineNameInput, RowActions, RowLabel, TreeRow } from '@mandor/ui';
import { useState } from 'react';
import { useStore } from 'zustand';

import { docsStore } from '../../docs-store.js';
import { useDocDrag } from '../../hooks/useDocDrag.js';
import { useDrawnDocs } from '../../hooks/useDrawnDocs.js';
import { cancelDocNaming } from '../../lib/cancel-doc-naming.js';
import { docEntity } from '../../lib/doc-entity.js';
import { docPinKey } from '../../lib/doc-pins.js';
import { renameDocLine } from '../../lib/rename-doc.js';
import { CopyMark } from './CopyMark.js';
import { DocRowMenu } from './DocRowMenu.js';

type DocRowProps = {
    expanded: boolean | undefined;
    level: number;
    node: DocNode;
    workspaceId: string;
};

const GLYPHS = { doc: MarkdownIcon, folder: FolderIcon } as const;

/**
 * One doc or folder of the tree: its glyph, its name — or the field that renames it, in the same
 * place — and the menu of what can be done to it. The file of a doc is its address and is never
 * drawn. While its name is being typed it cannot be dragged.
 */
export function DocRow({ expanded, level, node, workspaceId }: DocRowProps) {
    const renaming = useStore(docsStore, (state) => state.renaming === node.path);
    const nodes = useDrawnDocs();
    const [element, setElement] = useState<HTMLDivElement | null>(null);
    const mode = treeItemMode(nodes, node, expanded === false);
    const drop = useDocDrag(renaming ? null : element, { level, mode, node, workspaceId });
    const Glyph = GLYPHS[node.kind];

    return (
        <div
            data-drop={drop ?? undefined}
            data-level={String(level)}
            data-part="doc-row"
            data-path={node.path}
            ref={setElement}
            role="presentation"
        >
            <TreeRow>
                <Glyph size="md" />
                <DocRowName node={node} renaming={renaming} workspaceId={workspaceId} />
                <CopyMark node={node} />
                <DocClashMark node={node} workspaceId={workspaceId} />
                <DocPinMark node={node} />
                <RowActions>
                    <DocRowMenu node={node} workspaceId={workspaceId} />
                </RowActions>
            </TreeRow>
        </div>
    );
}

function DocPinMark({ node }: { node: DocNode }) {
    const pinKey = docPinKey(node);

    if (pinKey === null) {
        return null;
    }

    return <PinMark area="docs" pinKey={pinKey} />;
}

function DocRowName({
    node,
    renaming,
    workspaceId,
}: {
    node: DocNode;
    renaming: boolean;
    workspaceId: string;
}) {
    const messages = useMessages('docs');
    const shellWords = useMessages('shell');

    function commit(value: string): boolean {
        const name = value.trim();

        if (name.length === 0) {
            return false;
        }

        docsStore.getState().setRenaming(null);
        fireAndForget(renameDocLine(workspaceId, node, name));

        return true;
    }

    if (renaming) {
        return (
            <InlineNameInput
                label={messages('renameField')}
                onCancel={() => {
                    docsStore.getState().setRenaming(null);
                }}
                onCommit={commit}
                onEscape={() => {
                    fireAndForget(cancelDocNaming(workspaceId, node));
                }}
                value={node.title}
            />
        );
    }

    // A doc nothing could be read from still has a row: it says it has no name.
    return <RowLabel>{node.title === '' ? shellWords('untitled') : node.title}</RowLabel>;
}

/** A doc whose changes clash wears the mark; a folder is never a file in conflict of its own. */
function DocClashMark({ node, workspaceId }: { node: DocNode; workspaceId: string }) {
    if (node.kind !== 'doc') {
        return null;
    }

    return <EntityConflictMark entity={docEntity(workspaceId, node.name)} />;
}
