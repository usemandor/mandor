import { syncBridge } from '../../../app/sync-bridge.js';
import { requestsStore } from '../requests-store.js';
import { CUT_SEND, holdBack } from './send-item.js';

/**
 * Cuts the send of a resource. One that has not left yet ends here and never leaves. One on its
 * way is cut in main, and its own answer says how it ended. With no send there is nothing to do.
 */
export async function cancelItem(resource: string): Promise<void> {
    const entry = requestsStore.getState().sends[resource];

    if (entry?.state !== 'sending') {
        return;
    }

    if (holdBack(entry.sendId)) {
        requestsStore.getState().finishSend(resource, entry.sendId, CUT_SEND);

        return;
    }

    await syncBridge.request.cancel({ sendId: entry.sendId });
}
