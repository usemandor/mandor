import { exampleItemOf, examplePartsOf, itemPartsOf } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import { exampleRequest, type SendableItem } from '@mandor/schema';
import { bridge, shellStore } from '@mandor/shell';

import { requestsStore } from '../requests-store.js';
import { exampleAt, exampleShown } from './example-draft-write.js';
import { requestOf } from './load-request.js';
import { openLooseRequest } from './open-loose-request.js';

/**
 * The request the window holds for the item, else what its file says. A read made here is not
 * kept: no tab looks at the item, so nothing would let it go or read it again.
 */
async function parentOf(resource: string): Promise<SendableItem | ErrorCode | null> {
    const held = requestsStore.getState().requests[resource];
    const parts = itemPartsOf(resource);

    if (held !== undefined || parts === null) {
        return held ?? null;
    }

    const result = await bridge.collections.readItem({
        path: parts.path,
        workspaceId: parts.workspaceId,
    });

    if (!result.ok) {
        return result.error.code;
    }

    return requestOf(result.value) ?? 'fs-read';
}

/**
 * Opens an example as a request of its own: the request it hangs from with what the example
 * changes laid over it, as the window shows it, in a tab that belongs to no collection yet. The
 * copy carries no examples, and it is named after both, so it is told apart from the request it
 * came from. Answers why the request could not be read, or nothing.
 */
export async function openExampleAsRequest(resource: string): Promise<ErrorCode | null> {
    const parts = examplePartsOf(resource);
    const item = exampleItemOf(resource);

    if (parts === null || item === null) {
        return null;
    }

    const parent = await parentOf(item);

    if (typeof parent === 'string') {
        return parent;
    }

    const example = exampleShown(resource) ?? exampleAt(parent ?? undefined, parts.key);

    if (parent === null || example === undefined) {
        return null;
    }

    openLooseRequest(
        shellStore.getState().activeGroupId,
        parent.kind,
        `${parent.name} — ${example.name}`,
        (blank) => ({
            ...blank,
            ...exampleRequest(parent, example),
            examples: [],
            name: blank.name,
        }),
    );

    return null;
}
