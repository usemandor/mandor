import {
    createMessageItem,
    MESSAGE_ITEM_KIND,
    messageItemBody,
    newId,
    REQUEST_ITEM_KIND,
    requestItemBody,
    requestItemSchema,
} from '@mandor/schema';
import type { z } from 'zod';

import {
    createCollection,
    createCollectionFolder,
    createCollectionItem,
    writeItem,
} from '../../src/index.js';

/**
 * The writes of a process that is not the app, the way an agent makes them: through the same
 * writers, into the repo of an app that is open. Each answers the path of what it made.
 */

/** The repo and the workspace a write goes to. */
export type Place = { root: string; workspaceId: string };

export type RequestFields = Omit<z.input<typeof requestItemSchema>, 'name'>;

export function outsideCollection(place: Place, name: string): Promise<string> {
    return createCollection(place.root, place.workspaceId, { id: newId(), name });
}

export function outsideFolder(place: Place, parent: string, name: string): Promise<string> {
    return createCollectionFolder(place.root, place.workspaceId, parent, { id: newId(), name });
}

export async function outsideRequest(
    place: Place,
    parent: string,
    name: string,
    fields: RequestFields,
): Promise<string> {
    const path = await createCollectionItem(place.root, place.workspaceId, parent, {
        id: newId(),
        kind: REQUEST_ITEM_KIND,
        name,
    });

    await rewriteRequest(place, path, name, fields);

    return path;
}

export async function rewriteRequest(
    place: Place,
    path: string,
    name: string,
    fields: RequestFields,
): Promise<void> {
    await writeItem(place.root, place.workspaceId, path, {
        kind: REQUEST_ITEM_KIND,
        name,
        tags: [],
        body: requestItemBody(requestItemSchema.parse({ name, ...fields })),
    });
}

export async function outsideMessage(
    place: Place,
    parent: string,
    name: string,
    payload: string,
): Promise<string> {
    const path = await createCollectionItem(place.root, place.workspaceId, parent, {
        id: newId(),
        kind: MESSAGE_ITEM_KIND,
        name,
    });

    await rewriteMessage(place, path, name, payload);

    return path;
}

export async function rewriteMessage(
    place: Place,
    path: string,
    name: string,
    payload: string,
): Promise<void> {
    await writeItem(place.root, place.workspaceId, path, {
        kind: MESSAGE_ITEM_KIND,
        name,
        tags: [],
        body: messageItemBody(createMessageItem({ name, payload })),
    });
}
