import type { ChangedEntity } from '@mandor/schema';
import { entityOfPath } from '@mandor/store-fs';

/** How long the paths of landed documents gather before the window is told of them. */
const EVERY_MS = 250;

/** A path of a landing is a file, or the folder of a collection, which its definition speaks for. */
function entityOfPlace(path: string): ChangedEntity | null {
    return entityOfPath(path) ?? entityOfPath(`${path}/collection.yaml`);
}

/**
 * Tells what documents landed wrote, each entity once: many that land close together are one
 * word to the window, not one each.
 */
export function createImportChanges(
    push: (root: string, changes: ChangedEntity[]) => void,
    everyMs = EVERY_MS,
): (root: string, paths: readonly string[]) => void {
    const held = new Map<string, Map<string, ChangedEntity>>();

    function flush(root: string): void {
        const changes = [...(held.get(root)?.values() ?? [])];

        held.delete(root);
        push(root, changes);
    }

    return (root, paths) => {
        let entities = held.get(root);

        if (entities === undefined) {
            entities = new Map();
            held.set(root, entities);
            setTimeout(() => {
                flush(root);
            }, everyMs);
        }

        for (const path of paths) {
            const entity = entityOfPlace(path);

            if (entity !== null) {
                entities.set(JSON.stringify(entity), entity);
            }
        }
    };
}
