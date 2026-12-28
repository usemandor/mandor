import { type RequestSendRequest, type Result, success } from '@mandor/ipc';
import { parseSendableItem, type SendableItem } from '@mandor/schema';
import { readItem } from '@mandor/store-fs';

import { failureOfRun } from '../failure/failure-of-run.js';

/** Where a request is read from, and where it lives in its collection; nowhere when loose. */
export type RequestSource = {
    itemPath: RequestSendRequest['itemPath'];
    read: () => Promise<Result<SendableItem>>;
};

/**
 * The request of a collection, read from its file with its kind: one that does not hold a request
 * sent over HTTP is a refusal.
 */
export function storedSource(root: string, workspaceId: string, itemPath: string): RequestSource {
    return {
        itemPath,
        read: async () => {
            try {
                return success(parseSendableItem(await readItem(root, workspaceId, itemPath)));
            } catch (error) {
                return failureOfRun(error);
            }
        },
    };
}

/** A request that is in no collection, as the caller holds it. */
export function looseSource(request: SendableItem): RequestSource {
    return { itemPath: null, read: () => Promise.resolve(success(request)) };
}
