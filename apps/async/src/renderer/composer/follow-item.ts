import { itemNameOf, itemPartsOf } from '@mandor/collections';
import type { ChangedEntity, CollectionItemFields } from '@mandor/schema';
import { settlePendingWrites } from '@mandor/shell';

import { asyncBridge } from '../app/async-bridge.js';
import { COMPOSERS } from './composers.js';

/** The items the connections have mounted, one per composer holding a file of the collection. */
function mountedResources(): string[] {
    return Object.values(COMPOSERS).flatMap((composer) =>
        composer.mounted().map(({ resource }) => resource),
    );
}

/** Puts the file back on every connection that holds it with nothing to lose. */
function replaceClean(resource: string, fields: CollectionItemFields): void {
    for (const composer of Object.values(COMPOSERS)) {
        const clean = composer
            .mounted()
            .filter((held) => held.resource === resource)
            .filter((held) => composer.ask(held.connectionId) === null);

        for (const { connectionId, name } of clean) {
            composer.place(connectionId, { name: itemNameOf(resource, name), resource }, fields);
        }
    }
}

/**
 * Brings every connection that has an item mounted with nothing written over it up to its file.
 * One with something written keeps it, and one whose file cannot be read keeps what it shows.
 */
export async function followItem(resource: string): Promise<void> {
    // Asked first: free text is no resource to take apart, and nothing has it mounted.
    if (!mountedResources().includes(resource)) {
        return;
    }

    const parts = itemPartsOf(resource);

    if (parts === null) {
        return;
    }

    await settlePendingWrites();

    const result = await asyncBridge.collections.readItem({
        path: parts.path,
        workspaceId: parts.workspaceId,
    });

    if (result.ok) {
        replaceClean(resource, result.value);
    }
}

/** Follows the mounted items whose files changed on disk without the window. */
export async function followChangedItems(changes: readonly ChangedEntity[]): Promise<void> {
    const changed = [...new Set(mountedResources())].filter((resource) => {
        const parts = itemPartsOf(resource);

        return changes.some(
            (entity) =>
                entity.area === 'collections' &&
                entity.workspaceId === parts?.workspaceId &&
                entity.path === parts.path,
        );
    });

    await Promise.all(changed.map((resource) => followItem(resource)));
}
