import { ItemKind } from '@mandor/collections';
import { GraphqlIcon } from '@mandor/icons';
import { GRAPHQL_REQUEST_ITEM_KIND } from '@mandor/schema';

import { useExampleActions } from './hooks/useExampleActions.js';
import { releaseRequestItem } from './lib/release-example.js';
import { requestHasDraft, saveRequestAndExamples } from './lib/request-example-drafts.js';
import { requestsStore } from './requests-store.js';
import { RequestItemParts } from './RequestItemParts.js';

/**
 * An item of kind graphql is a request too: it opens in the same panel, keeps its draft, its
 * examples and its saving the same way, and only what it sends differs. The tree marks it `GQL`
 * where a request of HTTP shows its method. The consoles of the sends are followed by the kind of
 * request of HTTP, for every send of the window, whatever its kind.
 */
export function GraphqlItemKind() {
    const { logic } = useExampleActions();

    return (
        <ItemKind
            component={GraphqlIcon}
            // A draft nobody saved: Sync puts a request on disk when the person says so.
            dirty={(resource) => requestHasDraft(requestsStore.getState(), resource)}
            examples={logic}
            kind={GRAPHQL_REQUEST_ITEM_KIND}
            newLabel="requests:graphqlRequest"
            release={releaseRequestItem}
            save={saveRequestAndExamples}
            transport="graphql"
        >
            <RequestItemParts />
        </ItemKind>
    );
}
