import { itemNameOf, itemPartsOf } from '@mandor/collections';
import type { ChangedEntity, CollectionItemFields } from '@mandor/schema';
import { settlePendingWrites } from '@mandor/shell';

import { asyncBridge } from '../app/async-bridge.js';
import { composedKindNamed } from './composed-kind.js';
import { type Composer, COMPOSERS } from './composers.js';

/** The items the connections have mounted, one per composer holding a file of the collection. */
function mountedResources(): string[] {
    return Object.values(COMPOSERS).flatMap((composer) =>
        composer.mounted().map(({ resource }) => resource),
    );
}

/**
 * Puts the file back on every connection of a composer that holds it with nothing to lose. A file
 * that became another type leaves those that no longer send it: they have nothing to show it with.
 */
function bringUp(composer: Composer, resource: string, fields: CollectionItemFields): void {
    const clean = composer
        .mounted()
        .filter((held) => held.resource === resource)
        .filter((held) => composer.ask(held.connectionId) === null);
    const kind = composedKindNamed(fields.kind);

    if (kind === undefined || COMPOSERS[kind] !== composer) {
        clean.forEach(({ connectionId }) => {
            composer.clear(connectionId);
        });

        return;
    }

    for (const { connectionId, name } of clean) {
        composer.place(connectionId, { name: itemNameOf(resource, name), resource }, fields);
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
        for (const composer of Object.values(COMPOSERS)) {
            bringUp(composer, resource, result.value);
        }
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
