/**
 * One write to the disk: the file it touches, how it is made and how it is taken back. One after
 * which nothing can fail has no way back.
 */
export type DiskStep = {
    file: string;
    apply: () => Promise<void>;
    revert?: (() => Promise<void>) | undefined;
};

/** The step that stopped the rest, why, and the files that could not be put back. */
export type Stopped = { file: string; reason: unknown; left: string[] };

type Outcome = { step: DiskStep; refused?: { reason: unknown } };

function outcomeOf(step: DiskStep, done: Promise<void>): Promise<Outcome> {
    return done.then(
        () => ({ step }),
        (reason: unknown) => ({ step, refused: { reason } }),
    );
}

/** Takes steps back, the last one first, and tells the files that stayed changed. */
async function takenBack(steps: DiskStep[]): Promise<string[]> {
    const left: string[] = [];

    for (const step of [...steps].reverse()) {
        const { refused } = await outcomeOf(step, Promise.resolve(step.revert?.()));

        left.push(...(refused === undefined ? [] : [step.file]));
    }

    return left;
}

/**
 * Makes the writes stage by stage, those of one stage at once. When one is refused, every one that
 * did land is taken back; nothing is answered when all of them landed.
 */
export async function applyAllOrNone(
    stages: readonly (readonly DiskStep[])[],
): Promise<Stopped | undefined> {
    const applied: DiskStep[] = [];

    for (const stage of stages) {
        const outcomes = await Promise.all(stage.map((step) => outcomeOf(step, step.apply())));
        const landed = outcomes.filter(({ refused }) => refused === undefined);
        const [stopped] = outcomes.filter(({ refused }) => refused !== undefined);

        applied.push(...landed.map(({ step }) => step));

        if (stopped !== undefined) {
            const left = await takenBack(applied);

            return { file: stopped.step.file, reason: stopped.refused?.reason, left };
        }
    }

    return undefined;
}
