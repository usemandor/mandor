import { ItemKind } from '@mandor/collections';
import { TransportGrpcIcon } from '@mandor/icons';
import { GRPC_REQUEST_ITEM_KIND } from '@mandor/schema';

import { useExampleActions } from './hooks/useExampleActions.js';
import { releaseRequestItem } from './lib/release-example.js';
import { requestHasDraft, saveRequestAndExamples } from './lib/request-example-drafts.js';
import { requestsStore } from './requests-store.js';
import { RequestItemParts } from './RequestItemParts.js';

/**
 * An item of kind grpc is a request too: the same panel, draft, examples and saving. What differs
 * is what it sends, and the glyph the tree marks it with.
 */
export function GrpcItemKind() {
    const { logic } = useExampleActions();

    return (
        <ItemKind
            component={TransportGrpcIcon}
            dirty={(resource) => requestHasDraft(requestsStore.getState(), resource)}
            examples={logic}
            kind={GRPC_REQUEST_ITEM_KIND}
            newLabel="requests:grpcRequest"
            release={releaseRequestItem}
            save={saveRequestAndExamples}
            transport="grpc"
        >
            <RequestItemParts />
        </ItemKind>
    );
}
