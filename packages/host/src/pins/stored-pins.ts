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

/** The pins of a workspace as they are on disk. */
export async function storedPins(root: string, workspaceId: string): Promise<Pins> {
    const stored = await readPins(root, workspaceId);

    return { collections: readable(stored, 'collections'), docs: readable(stored, 'docs') };
}

/** The same without what is gone, which leaves the file too. */
export async function presentPins(root: string, workspaceId: string): Promise<Pins> {
    const stored = await storedPins(root, workspaceId);
    const held = stored.collections.length + stored.docs.length;

    if (held === 0) {
        return stored;
    }

    const targets = await pinTargets(root, workspaceId);
    const present = {
        collections: stored.collections.filter((key) => targets.collections.has(key)),
        docs: stored.docs.filter((key) => targets.docs.has(key)),
    };

    if (present.collections.length + present.docs.length < held) {
        await writePins(root, workspaceId, present);
    }

    return present;
}
