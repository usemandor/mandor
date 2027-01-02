import { ItemKind } from '@mandor/collections';
import { HttpIcon } from '@mandor/icons';
import { REQUEST_ITEM_KIND } from '@mandor/schema';
import { registerResourceMove } from '@mandor/shell';
import { useEffect } from 'react';

import { useExampleActions } from './hooks/useExampleActions.js';
import { useScriptConsole } from './hooks/useScriptConsole.js';
import { useSendConsole } from './hooks/useSendConsole.js';
import { followLive } from './lib/live-store.js';
import { releaseRequestItem } from './lib/release-example.js';
import { followScriptOutput } from './lib/script-output-store.js';
import { requestHasDraft, saveRequestAndExamples } from './lib/request-example-drafts.js';
import { requestsStore } from './requests-store.js';
import { RequestItemParts } from './RequestItemParts.js';

/**
 * What Sync knows that the collection does not: an item of kind request is drawn by this feature.
 * The package never names the kind, so Async declares its own and neither sees the other.
 * A request always opens a tab of its own: its destination lives inside it, and there is no
 * connection to hand it to. The tab says when the draft is not on the file yet: Sync puts a
 * request on disk when the person saves it, and not before. While the kind is declared, what
 * the scripts of each send say is kept for the answer that shows it, GraphQL requests included.
 */
export function RequestItemKind() {
    const { logic } = useExampleActions();

    // The kind lives as long as the window: it follows the scripts from mount to unmount.
    useEffect(() => followScriptOutput(), []);
    // And what arrives of an answer of events.
    useEffect(() => followLive(), []);
    // And a request that changes folder or name, with the answer on its panel.
    useEffect(() => registerResourceMove(requestsStore.getState().followMove), []);
    useScriptConsole();
    useSendConsole();

    return (
        <ItemKind
            component={HttpIcon}
            // A draft nobody saved: Sync puts a request on disk when the person says so.
            dirty={(resource) => requestHasDraft(requestsStore.getState(), resource)}
            examples={logic}
            kind={REQUEST_ITEM_KIND}
            newLabel="requests:httpRequest"
            release={releaseRequestItem}
            save={saveRequestAndExamples}
            transport="http"
        >
            <RequestItemParts />
        </ItemKind>
    );
}
