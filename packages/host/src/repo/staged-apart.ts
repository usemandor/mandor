import { stageFiles, unstagedParts } from '@mandor/git';
import { inRepoTurn } from '@mandor/store-fs';

import { trackWrite } from '../runtime/write-drain.js';

/** The files of a large commit, as they are handed to git ahead of it. */
export type ApartFiles = {
    /** Asked in the turn that splits them. */
    paths: () => Promise<readonly string[]>;
    /** What of a part still goes, asked again in the turn of that part. */
    still: (part: readonly string[]) => Promise<readonly string[]>;
    stopped: () => boolean;
};

/** A turn of the repo behind whoever else asks for one, held by the drain of writes. */
export function inTurnBehind<T>(root: string, work: () => Promise<T>): Promise<T> {
    return trackWrite(inRepoTurn(root, work, { behind: true }));
}

/**
 * Hands git the files of a large commit in parts, each in a turn of its own: writing them down is
 * most of what the commit takes, and a save made meanwhile waits for one part. A commit names its
 * own paths, so what waits here goes under no other message. Answers false when stopped halfway.
 */
export async function stagedApart(
    root: string,
    { paths, still, stopped }: ApartFiles,
): Promise<boolean> {
    // None when git does not answer: the commit asks it again, and says what it refuses.
    const parts = await inTurnBehind(root, async () =>
        unstagedParts(root, await paths()).catch((): string[][] => []),
    );

    // What fits in one part is staged by the commit itself, in the same turn.
    if (parts.length < 2) {
        return true;
    }

    for (const part of parts) {
        if (stopped()) {
            return false;
        }

        await inTurnBehind(root, () => stagePart(root, part, still));
    }

    return true;
}

/** A part git refuses, for a file gone meanwhile, is left whole to the commit. */
async function stagePart(
    root: string,
    part: readonly string[],
    still: ApartFiles['still'],
): Promise<void> {
    const now = await still(part);

    if (now.length > 0) {
        await stageFiles(root, [...now]).catch(() => undefined);
    }
}
