import { itemPartsOf } from '@mandor/collections';
import type { ResourceUri } from '@mandor/schema';

import { loosePartsOf } from './loose-resource.js';

/** The request a file is chosen for: the one that may send it. `itemPath` is `null` while unsaved. */
export type FilePlace = { itemPath: string | null; workspaceId: string };

export function filePlaceOf(resource: ResourceUri): FilePlace | null {
    const item = itemPartsOf(resource);

    if (item !== null) {
        return { itemPath: item.path, workspaceId: item.workspaceId };
    }

    const loose = loosePartsOf(resource);

    return loose === null ? null : { itemPath: null, workspaceId: loose.workspaceId };
}
