import { useMessages } from '@mandor/i18n';
import type { ModelNode } from '@mandor/schema';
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
import { useStore } from 'zustand';

import { componentEntity } from '../../lib/model-entity.js';
import { modelTreeView } from '../../lib/model-tree-view.js';
import { modelTree } from '../../lib/model-tree.js';
import { nameRefusal } from '../../lib/name-refusal.js';
import { modelsStore } from '../../models-store.js';
import { ModelRowAdd } from './ModelRowAdd.js';
import { ModelRowMenu } from './ModelRowMenu.js';
import { RowGlyph } from './RowGlyph.js';

type ModelRowProps = { line: FiledLine<ModelNode>; workspaceId: string };

const COPY_MARKS = {
    folder: 'copyMark',
    model: 'copyMark',
    response: 'responseCopyMark',
} as const;

/** One line of the tree: its glyph, its name or the field that renames it, its menu. */
export function ModelRow({ line, workspaceId }: ModelRowProps) {
    const messages = useMessages('models');
    const { node } = line;

    return (
        <FiledRow line={line} view={modelTreeView} workspaceId={workspaceId}>
            <RowGlyph node={node} />
            <ModelRowName node={node} workspaceId={workspaceId} />
            <FiledCopyMark copy={isCopy(node)} label={messages(COPY_MARKS[node.kind])} />
            <ModelClashMark node={node} workspaceId={workspaceId} />
            <FiledPinMark node={node} tree={modelTree} />
            <RowActions>
                <ModelRowAdd node={node} workspaceId={workspaceId} />
                <ModelRowMenu node={node} workspaceId={workspaceId} />
            </RowActions>
        </FiledRow>
    );
}

/** The name, which is refused in the field when it cannot name a component. */
function ModelRowName({ node, workspaceId }: { node: ModelNode; workspaceId: string }) {
    const messages = useMessages('models');
    const nodes = useStore(modelsStore, (state) => state.nodes);

    return (
        <FiledRowName
            label={messages('renameField')}
            node={node}
            refusal={(draft) => {
                if (node.kind === 'folder') {
                    return undefined;
                }

                const why = nameRefusal(nodes, node.name, draft, node.kind);

                return why === undefined ? undefined : messages(why);
            }}
            view={modelTreeView}
            workspaceId={workspaceId}
        />
    );
}

/** A component whose changes clash wears the mark; a folder is never a file in conflict. */
function ModelClashMark({ node, workspaceId }: { node: ModelNode; workspaceId: string }) {
    if (node.kind === 'folder') {
        return null;
    }

    return <EntityConflictMark entity={componentEntity(node.kind, workspaceId, node.name)} />;
}
