import { itemResource, loadCollection, writeItemFile } from '@mandor/collections';
import { failure, success, type Result } from '@mandor/ipc';
import { sendableItemBody } from '@mandor/schema';
import { bridge, onceOnDisk, originName } from '@mandor/shell';

import { requestsStore } from '../requests-store.js';
import { loosePartsOf } from './loose-resource.js';

type SaveTo = {
    name: string;
    /** The collection or folder it goes into. */
    parent: string;
    resource: string;
};

/**
 * Puts a request saved nowhere into the collection, as it stands on screen, under the name and in
 * the folder chosen; a name left blank keeps the one it wore. The name goes as it was written:
 * the item is filed under an id, so a sibling that reads the same is no clash. Answers the path
 * the item took; the request saved nowhere lets go of its draft, so the tab that held it closes
 * without asking. A folder still on its way is waited for; one that never got there saves
 * nothing and answers nothing, and the draft stays.
 */
export async function saveLooseRequest({
    name,
    parent,
    resource,
}: SaveTo): Promise<Result<string> | null> {
    const workspaceId = loosePartsOf(resource)?.workspaceId;
    const request = requestsStore.getState().requests[resource];

    if (workspaceId === undefined || request === undefined) {
        return failure('unknown', 'the request is no longer in the window');
    }

    const typed = name.trim();
    const chosen = typed.length > 0 ? typed : request.name;
    const made = await onceOnDisk(workspaceId, parent, (now) =>
        bridge.collections.create({
            itemKind: request.kind,
            name: chosen,
            parent: now,
            workspaceId,
        }),
    );

    if (!made?.ok) {
        return made;
    }

    const kept = { ...request, name: chosen };
    const written = await writeMade(workspaceId, made.value, {
        kind: kept.kind,
        name: chosen,
        ...sendableItemBody(kept),
    });

    if (!written?.ok) {
        return written;
    }

    requestsStore.getState().setRequest(itemResource(originName(), workspaceId, made.value), kept);
    requestsStore.getState().clearPending(resource);
    await loadCollection(workspaceId, [made.value]);

    return success(made.value);
}

/**
 * Writes the item just made, or takes it back: one with nothing in it would stay in the
 * collection, and a retry would make another. Nothing for one taken away with its folder before
 * it was written.
 */
async function writeMade(
    workspaceId: string,
    path: string,
    fields: Parameters<typeof writeItemFile>[0]['fields'],
) {
    const written = await writeItemFile({ fields, path, workspaceId });

    if (written !== null && !written.ok) {
        await bridge.collections.delete({ workspaceId, path });
        await loadCollection(workspaceId);
    }

    return written;
}
