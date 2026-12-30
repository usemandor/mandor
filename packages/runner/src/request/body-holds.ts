import { inTurn, removeBodies } from '@mandor/store-fs';

/** The bodies one send keeps from removal, from the moment it writes them until it lets them go. */
export type BodyHold = {
    keep: (ref: string) => void;
    /** Once its entry names them, or there will be none: the send is over either way. */
    release: () => void;
};

/** How many sends in flight hold each body, by the root of the origin whose store it is in. */
const HELD = new Map<string, Map<string, number>>();

/** What each removal that takes its time has seen held, by the root of its origin. */
const WATCHING = new Map<string, Set<Set<string>>>();

function countsOf(root: string): Map<string, number> {
    const known = HELD.get(root);

    if (known !== undefined) {
        return known;
    }

    const counts = new Map<string, number>();

    HELD.set(root, counts);

    return counts;
}

function letGo(root: string, ref: string): void {
    const counts = countsOf(root);
    const held = counts.get(ref);

    if (held !== undefined && held > 1) {
        counts.set(ref, held - 1);

        return;
    }

    counts.delete(ref);

    if (counts.size === 0) {
        HELD.delete(root);
    }
}

/**
 * The hold of one send. A send spills its bodies before it writes the entry that names them; in
 * between, the bodies are named by nobody, and an old entry of the same bytes that goes would take
 * them along.
 */
export function bodyHold(root: string): BodyHold {
    const kept: string[] = [];

    return {
        keep: (ref) => {
            const counts = countsOf(root);

            counts.set(ref, (counts.get(ref) ?? 0) + 1);
            WATCHING.get(root)?.forEach((seen) => seen.add(ref));
            kept.push(ref);
        },
        release: () => {
            for (const ref of kept.splice(0)) {
                letGo(root, ref);
            }
        },
    };
}

/** Deletes the stored bodies no entry names any more, except those a send in flight holds. */
export async function removeUnheldBodies(root: string, refs: readonly string[]): Promise<void> {
    await inTurn(root, async () => {
        const held = HELD.get(root);

        await removeBodies(
            root,
            refs.filter((ref) => held?.has(ref) !== true),
        );
    });
}

/** A removal decided over a list of the entries that may take long to read. */
export type BodyRemoval = {
    /** Deletes the bodies no send holds, nor held since the removal began. */
    remove: (refs: readonly string[]) => Promise<void>;
    done: () => void;
};

/**
 * Begins a removal before its entries are listed. A send that writes its entry afterwards is in
 * no list, and it may have let its bodies go by the time they are removed: what was held at any
 * moment in between stays.
 */
export function bodyRemoval(root: string): BodyRemoval {
    const seen = new Set(HELD.get(root)?.keys());
    const watching = WATCHING.get(root) ?? new Set<Set<string>>();

    WATCHING.set(root, watching.add(seen));

    return {
        remove: (refs) =>
            removeUnheldBodies(
                root,
                refs.filter((ref) => !seen.has(ref)),
            ),
        done: () => {
            watching.delete(seen);

            if (watching.size === 0) {
                WATCHING.delete(root);
            }
        },
    };
}
