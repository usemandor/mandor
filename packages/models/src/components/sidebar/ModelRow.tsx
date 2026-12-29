import { useMessages } from '@mandor/i18n';
import { FolderIcon, ModelIcon } from '@mandor/icons';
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

import { modelEntity } from '../../lib/model-entity.js';
import { modelTreeView } from '../../lib/model-tree-view.js';
import { modelTree } from '../../lib/model-tree.js';
import { nameRefusal } from '../../lib/name-refusal.js';
import { modelsStore } from '../../models-store.js';
import { ModelRowAdd } from './ModelRowAdd.js';
import { ModelRowMenu } from './ModelRowMenu.js';

type ModelRowProps = { line: FiledLine<ModelNode>; workspaceId: string };

const GLYPHS = { model: ModelIcon, response: ModelIcon, folder: FolderIcon } as const;

/** One model or folder of the tree: its glyph, its name or the field that renames it, its menu. */
export function ModelRow({ line, workspaceId }: ModelRowProps) {
    const messages = useMessages('models');
    const { node } = line;
    const Glyph = GLYPHS[node.kind];

    return (
        <FiledRow line={line} view={modelTreeView} workspaceId={workspaceId}>
            <Glyph size="md" />
            <ModelRowName node={node} workspaceId={workspaceId} />
            <FiledCopyMark copy={isCopy(node)} label={messages('copyMark')} />
            <ModelClashMark node={node} workspaceId={workspaceId} />
            <FiledPinMark node={node} tree={modelTree} />
            <RowActions>
                <ModelRowAdd node={node} workspaceId={workspaceId} />
                <ModelRowMenu node={node} workspaceId={workspaceId} />
            </RowActions>
        </FiledRow>
    );
}

/** The name, which for a model is refused in the field when it cannot name one. */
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

                const why = nameRefusal(nodes, node.name, draft);

                return why === undefined ? undefined : messages(why);
            }}
            view={modelTreeView}
            workspaceId={workspaceId}
        />
    );
}

/** A model whose changes clash wears the mark; a folder is never a file in conflict of its own. */
function ModelClashMark({ node, workspaceId }: { node: ModelNode; workspaceId: string }) {
    if (node.kind !== 'model') {
        return null;
    }

    return <EntityConflictMark entity={modelEntity(workspaceId, node.name)} />;
}
