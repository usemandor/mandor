import { FolderIcon, MarkdownIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { DocNode } from '@mandor/schema';
import {
    EntityConflictMark,
    FiledCopyMark,
    FiledPinMark,
    FiledRow,
    FiledRowName,
    type FiledLine,
    isCopy,
} from '@mandor/shell';
import { RowActions } from '@mandor/ui';

import { docEntity } from '../../lib/doc-entity.js';
import { docTreeView } from '../../lib/doc-tree-view.js';
import { docTree } from '../../lib/doc-tree.js';
import { DocRowAdd } from './DocRowAdd.js';
import { DocRowMenu } from './DocRowMenu.js';

type DocRowProps = { line: FiledLine<DocNode>; workspaceId: string };

const GLYPHS = { doc: MarkdownIcon, folder: FolderIcon } as const;

/**
 * One doc or folder of the tree: its glyph, its name — or the field that renames it, in the same
 * place — and the menu of what can be done to it. The file of a doc is its address and is never
 * drawn.
 */
export function DocRow({ line, workspaceId }: DocRowProps) {
    const messages = useMessages('docs');
    const { node } = line;
    const Glyph = GLYPHS[node.kind];

    return (
        <FiledRow line={line} view={docTreeView} workspaceId={workspaceId}>
            <Glyph size="md" />
            <FiledRowName
                label={messages('renameField')}
                node={node}
                view={docTreeView}
                workspaceId={workspaceId}
            />
            <FiledCopyMark copy={isCopy(node)} label={messages('copyMark')} />
            <DocClashMark node={node} workspaceId={workspaceId} />
            <FiledPinMark node={node} tree={docTree} />
            <RowActions>
                <DocRowAdd node={node} workspaceId={workspaceId} />
                <DocRowMenu node={node} workspaceId={workspaceId} />
            </RowActions>
        </FiledRow>
    );
}

/** A doc whose changes clash wears the mark; a folder is never a file in conflict of its own. */
function DocClashMark({ node, workspaceId }: { node: DocNode; workspaceId: string }) {
    if (node.kind !== 'doc') {
        return null;
    }

    return <EntityConflictMark entity={docEntity(workspaceId, node.name)} />;
}
