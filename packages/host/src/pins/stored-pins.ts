import { pinsSchema, type PinArea, type Pins } from '@mandor/ipc';
import { pinTargets, readPins, writePins } from '@mandor/store-fs';

/** The keys of one list that still read as such: a hand or a crash may have left anything. */
function readable(stored: unknown, area: PinArea): string[] {
    const list: unknown =
        typeof stored === 'object' && stored !== null ? Reflect.get(stored, area) : undefined;
    const key = pinsSchema.shape[area].element;

    return Array.isArray(list)
        ? list.filter((each): each is string => key.safeParse(each).success)
        : [];
}

/** How many pins the lists hold in all. */
function heldBy({ collections, docs, models }: Pins): number {
    return collections.length + docs.length + models.length;
}

/** The pins of a workspace as they are on disk. */
export async function storedPins(root: string, workspaceId: string): Promise<Pins> {
    const stored = await readPins(root, workspaceId);

    return {
        collections: readable(stored, 'collections'),
        docs: readable(stored, 'docs'),
        models: readable(stored, 'models'),
    };
}

/** The same without what is gone, which leaves the file too. */
export async function presentPins(root: string, workspaceId: string): Promise<Pins> {
    const stored = await storedPins(root, workspaceId);
    const held = heldBy(stored);

    if (held === 0) {
        return stored;
    }

    const targets = await pinTargets(root, workspaceId);
    const present = {
        collections: stored.collections.filter((key) => targets.collections.has(key)),
        docs: stored.docs.filter((key) => targets.docs.has(key)),
        models: stored.models.filter((key) => targets.models.has(key)),
    };

    if (heldBy(present) < held) {
        await writePins(root, workspaceId, present);
    }

    return present;
}
