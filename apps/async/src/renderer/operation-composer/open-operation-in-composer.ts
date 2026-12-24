import { collectionStore, nodeAt } from '@mandor/collections';
import {
    type CollectionItemFields,
    type GraphqlBlock,
    parseCollectionItem,
    parseOperationItem,
    parseResourceUri,
} from '@mandor/schema';
import { fireAndForget, selectActiveTabId, selectTabs, shellStore } from '@mandor/shell';

import { composedKindOf } from '../composer/composed-kind.js';
import { type ItemForTab, readItemIntoTab } from '../composer/read-item-into-tab.js';
import { composerEventsStore } from '../events/composer-events-store.js';
import { outboundPort } from '../outbound/outbound-registry.js';
import { operationComposerStore } from './operation-composer-store.js';

/** The connection the user is working in, when it is one that composes operations. */
function composingConnection(): string | null {
    const shell = shellStore.getState();
    const active = selectTabs(shell).find(
        (tab) => tab.kind === 'connection' && tab.id === selectActiveTabId(shell),
    );
    const target = outboundPort()
        ?.targets()
        .find((each) => each.id === active?.id);

    return active !== undefined && target !== undefined && composedKindOf(target.transport) === 'operation'
        ? active.id
        : null;
}

/**
 * Async composes its operations inside the GraphQL connection that sends them: choosing an
 * operation in the tree loads it into the composer of the connection the user is working in,
 * instead of opening a tab of its own. Only the connection in front takes it, and only a
 * connection that talks GraphQL; with any other in front the operation has nowhere to land and
 * the caller opens the tab it always did.
 */
export function openOperationInComposer(resource: string): boolean {
    const parts = parseResourceUri(resource);
    const connectionId = composingConnection();

    if (parts.scope !== 'workspace' || connectionId === null) {
        return false;
    }

    const node = nodeAt(collectionStore.getState().nodes, parts.path);

    if (node?.kind !== 'item') {
        return false;
    }

    fireAndForget(
        load({
            connectionId,
            name: node.name,
            path: parts.path,
            resource,
            workspaceId: parts.workspace,
        }),
    );

    return true;
}

/** What a composer opens with when the file could not be read or is not an operation. */
const EMPTY_GRAPHQL: GraphqlBlock = { query: '', variables: '' };

function graphqlOf(fields: CollectionItemFields | null): GraphqlBlock {
    if (fields === null) {
        return EMPTY_GRAPHQL;
    }

    try {
        return parseOperationItem(parseCollectionItem(fields)).graphql;
    } catch {
        return EMPTY_GRAPHQL;
    }
}

function load(input: ItemForTab): Promise<void> {
    return readItemIntoTab(input, (fields) => {
        // The operation takes the place of a raw event the connection held: the editor shows again.
        composerEventsStore.getState().clear(input.connectionId);
        operationComposerStore.getState().select(input.connectionId, {
            graphql: graphqlOf(fields),
            name: input.name,
            resource: input.resource,
        });
    });
}
