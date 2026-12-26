import type { RepoChange } from '@mandor/git';

/** Up to this many at once, each file written outside has a commit that names it. */
const NAMED_APART = 20;

/** The most files one commit takes: a save of the app waits for the one under way. */
const AT_ONCE = 500;

/**
 * What lands with `one`, of all that is due: by itself or, when it was written outside along with
 * many others, all of those. A folder copied in or a branch switched by hand is one change of
 * somebody, and git takes as long over a commit of one file as over one of hundreds: a commit
 * each kept every save, read and synchronization of the repo waiting for minutes.
 */
export function landingWith<T extends { change: RepoChange }>(one: T, due: Iterable<T>): T[] {
    if (one.change.kind !== 'outside-edit') {
        return [one];
    }

    const others = [...due].filter((each) => each !== one && each.change.kind === one.change.kind);

    return others.length < NAMED_APART ? [one] : [one, ...others].slice(0, AT_ONCE);
}

/** How a commit reads: by its own change, or by how many it holds. */
export function changeOf(landing: readonly { change: RepoChange }[]): RepoChange {
    const [first, ...others] = landing;

    if (first !== undefined && others.length === 0) {
        return first.change;
    }

    return { kind: 'outside-edits', count: landing.length };
}
