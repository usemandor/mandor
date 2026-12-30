import type { DiskChange } from './disk-change.js';
import type { WatchedPath } from './watched-path.js';

/** What the disk holds at a path. */
export type Standing = 'file' | 'folder' | 'nothing';

/** What is told of a name that came or went, by what the disk holds there now. */
const TOLD: Record<Standing, 'arrived' | 'changed' | 'removed'> = {
    file: 'changed',
    folder: 'arrived',
    nothing: 'removed',
};

/**
 * Reads a batch of watcher events as what happened to the repo. A rename fires one event per
 * name and neither of them says it was a rename, so what tells them apart is the disk: the
 * name that is no longer there went, and the name that is there arrived.
 */
export function diskChangesOf(
    watched: readonly WatchedPath[],
    standing: (path: string) => Standing,
): DiskChange[] {
    const renamed = watched
        .filter((entry) => entry.renamed)
        .map(({ path }) => ({ kind: TOLD[standing(path)], path }));
    const gone = renamed.filter(({ kind }) => kind === 'removed');
    const born = renamed.filter(({ kind }) => kind !== 'removed');

    return [
        ...moves(gone, born),
        ...watched
            .filter((entry) => !entry.renamed)
            .map(({ path }) => ({ kind: 'changed' as const, path })),
    ];
}

type Named = Exclude<DiskChange, { kind: 'moved' }>;

/**
 * Only a lone pair names a move. With several names gone and several arrived in one window any
 * pairing is a guess, and a wrong guess renames a resource that nobody renamed.
 */
function moves(gone: readonly Named[], born: readonly Named[]): DiskChange[] {
    const [from] = gone;
    const [to] = born;

    if (from !== undefined && to !== undefined && gone.length === 1 && born.length === 1) {
        return [{ kind: 'moved', from: from.path, to: to.path }];
    }

    return [...gone, ...born];
}
