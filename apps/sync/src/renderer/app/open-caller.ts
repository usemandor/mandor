import { openItem } from '@mandor/collections';
import type { ItemUse } from '@mandor/models';

/** A request that calls a component opens as any other. */
export function openCaller({ workspaceId, path, ...options }: ItemUse): string | undefined {
    return openItem(workspaceId, path, options);
}
