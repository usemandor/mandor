/** One change to the disk: the file it touches, how it is made and how it is taken back. */
export type Change = { file: string; apply: () => Promise<void>; revert: () => Promise<void> };

/** The change that stopped the rest, why, and the files that could not be put back. */
export type Stopped = { file: string; reason: unknown; left: string[] };

type Outcome = { change: Change; refused?: { reason: unknown } };

function outcomeOf(change: Change, done: Promise<void>): Promise<Outcome> {
    return done.then(
        () => ({ change }),
        (reason: unknown) => ({ change, refused: { reason } }),
    );
}

/** Takes changes back, the last one first, and tells the files that stayed changed. */
async function takenBack(changes: Change[]): Promise<string[]> {
    const left: string[] = [];

    for (const change of [...changes].reverse()) {
        const { refused } = await outcomeOf(change, change.revert());

        left.push(...(refused === undefined ? [] : [change.file]));
    }

    return left;
}

/**
 * Makes the changes stage by stage, those of one stage at once. When one is refused, every change
 * that did land is taken back; nothing is answered when all of them landed.
 */
export async function applyAllOrNone(
    stages: readonly (readonly Change[])[],
): Promise<Stopped | undefined> {
    const applied: Change[] = [];

    for (const stage of stages) {
        const outcomes = await Promise.all(
            stage.map((change) => outcomeOf(change, change.apply())),
        );
        const landed = outcomes.filter(({ refused }) => refused === undefined);
        const [stopped] = outcomes.filter(({ refused }) => refused !== undefined);

        applied.push(...landed.map(({ change }) => change));

        if (stopped !== undefined) {
            const left = await takenBack(applied);

            return { file: stopped.change.file, reason: stopped.refused?.reason, left };
        }
    }

    return undefined;
}
