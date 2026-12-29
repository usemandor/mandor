import { collectionStore, useCollectionRow } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import { ResponseIcon } from '@mandor/icons';
import { useSharedResponses } from '@mandor/models';
import type { CollectionItemNode } from '@mandor/schema';
import { MenuSub, MenuSubContent, MenuSubTrigger } from '@mandor/ui';
import { useStore } from 'zustand';

import { useAddToAll } from '../../hooks/useAddToAll.js';
import { requestsAt } from '../../lib/shared-calls.js';
import { SharedChoices } from './SharedChoices.js';

/**
 * «Add example to all» of a collection or folder. A workspace with no shared response, or a
 * level with no request, has no such line.
 */
export function AddToAllLine() {
    const { node } = useCollectionRow();
    const shared = useSharedResponses().length > 0;
    const nodes = useStore(collectionStore, (state) => state.nodes);
    const callers = shared ? requestsAt(nodes, node.path) : [];

    if (callers.length === 0) {
        return null;
    }

    return <AddToAllChoices callers={callers} />;
}

function AddToAllChoices({ callers }: { callers: readonly CollectionItemNode[] }) {
    const labels = useMessages('requests');
    const responses = useSharedResponses();
    const { node, workspaceId } = useCollectionRow();
    const addToAll = useAddToAll();

    return (
        <MenuSub>
            <MenuSubTrigger>
                <ResponseIcon />
                {labels('addToAll')}
            </MenuSubTrigger>
            <MenuSubContent>
                <SharedChoices
                    callers={callers}
                    onChoose={(response) => {
                        addToAll(workspaceId, response, node.path);
                    }}
                    responses={responses}
                />
            </MenuSubContent>
        </MenuSub>
    );
}
