import { subscribeItemTitles } from '@mandor/collections';

import { requestsStore } from '../requests-store.js';

/** The title of an example is in its request; whether the request is there at all, in the tree. */
export function subscribeExampleTitles(onChange: () => void): () => void {
    const stopRequests = requestsStore.subscribe((state, before) => {
        if (state.requests !== before.requests) {
            onChange();
        }
    });
    const stopTree = subscribeItemTitles(onChange);

    return () => {
        stopRequests();
        stopTree();
    };
}
