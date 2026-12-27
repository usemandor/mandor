import { readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

const LOCK = '.lock';

/** An empty lock this old belongs to a git that died holding it: git fills its own in seconds. */
const EMPTY_STALE_MS = 60_000;

/** One with something in it may be a `git commit -a` whose person is still writing the message. */
const WRITTEN_STALE_MS = 10 * 60_000;

/** A lock gone between the listing and the look is a git that just finished: nothing to remove. */
async function isStale(file: string): Promise<boolean> {
    const found = await stat(file).catch(() => null);

    if (found === null) {
        return false;
    }

    return Date.now() - found.mtimeMs > (found.size === 0 ? EMPTY_STALE_MS : WRITTEN_STALE_MS);
}

/**
 * The locks git takes at the top of its directory and for each ref, the ones a dead git left
 * removed: while one stays every commit and every fetch fails. Says whether it removed any.
 */
export async function removeStaleLocks(gitDir: string): Promise<boolean> {
    const top = await readdir(gitDir);
    const refs = await readdir(join(gitDir, 'refs'), { recursive: true });
    const locks = [...top, ...refs.map((path) => join('refs', path))].filter((path) =>
        path.endsWith(LOCK),
    );
    let removed = false;

    for (const lock of locks) {
        const file = join(gitDir, lock);

        if (await isStale(file)) {
            await rm(file, { force: true });
            removed = true;
        }
    }

    return removed;
}
