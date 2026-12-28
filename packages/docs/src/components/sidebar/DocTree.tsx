import { useMessages } from '@mandor/i18n';
import { shellStore } from '@mandor/shell';
import { Tree } from '@mandor/ui';
import { useRef } from 'react';
import { useStore } from 'zustand';

import { docsStore } from '../../docs-store.js';
import { useDocRenameKey } from '../../hooks/useDocRenameKey.js';
import { useDocSteps } from '../../hooks/useDocSteps.js';
import { useDrawnDocs } from '../../hooks/useDrawnDocs.js';
import { useFollowedDocLine } from '../../hooks/useFollowedDocLine.js';
import { useRevealedDocLine } from '../../hooks/useRevealedDocLine.js';
import { activateDocLine } from '../../lib/activate-doc-line.js';
import { docLines } from '../../lib/doc-lines.js';
import { DocDeleteDialog } from './DocDeleteDialog.js';
import { DocRow } from './DocRow.js';

/** A workspace nobody folded anything in, shared so the selector keeps answering the same thing. */
const NOTHING_FOLDED: readonly string[] = [];

type DocTreeProps = { workspaceId: string };

/**
 * The docs of a workspace as a `Tree`. The keys of its own —F2 to rename, Alt and the arrows to
 * move— are heard around it, and the question before deleting stands beside it, never inside a
 * line that scrolls away.
 */
export function DocTree({ workspaceId }: DocTreeProps) {
    const messages = useMessages('docs');
    const around = useRef<HTMLDivElement>(null);
    const nodes = useDrawnDocs();
    const folded = useStore(docsStore, (state) => state.folded[workspaceId] ?? NOTHING_FOLDED);
    const selected = useStore(docsStore, (state) => state.selected);
    const lines = docLines(nodes, folded);
    const revealed = useRevealedDocLine(workspaceId);
    const followed = useFollowedDocLine(workspaceId);

    useDocRenameKey(around);
    useDocSteps(workspaceId, around);

    return (
        <div className="flex flex-col" data-part="doc-tree" ref={around}>
            <Tree
                chevrons
                followed={followed}
                label={messages('heading')}
                lines={lines}
                onActivate={(id, activation) => {
                    const line = lines.find((each) => each.id === id);

                    if (line !== undefined) {
                        activateDocLine(workspaceId, line, activation);
                    }
                }}
                onDelete={(paths) => {
                    docsStore.getState().setDeleting(paths);
                }}
                onExpandedChange={(path, expanded) => {
                    docsStore.getState().fold(workspaceId, path, !expanded);
                }}
                onRevealed={() => {
                    shellStore.getState().setRevealing(null);
                }}
                onSelectedChange={(paths) => {
                    docsStore.getState().setSelected(paths);
                }}
                revealed={revealed}
                selected={selected}
            >
                {lines.map((line) => (
                    <DocRow
                        expanded={line.expanded}
                        key={line.id}
                        level={line.level}
                        node={line.node}
                        workspaceId={workspaceId}
                    />
                ))}
            </Tree>
            <DocDeleteDialog workspaceId={workspaceId} />
        </div>
    );
}
