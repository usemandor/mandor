import { onOriginLeft } from '../origin/origin-scope.js';
import {
    followingMoves,
    forgetMovesFrom,
    keepMove,
    settleMove,
    whereItIs,
    type Move,
} from './kept-moves.js';

/** A write main has not answered that changes what is at some paths of a workspace. */
export type UnansweredWrite = {
    workspaceId: string;
    /** Whether the file at `path` has to wait for the answer, as things stand now. */
    holdsUp: (path: string) => boolean;
    /** Where `path` is once answered, or nothing when there is nothing there. */
    pathAfter: (path: string, taken: boolean) => string | null;
    /** For one that puts something somewhere: what was moved away from there is another thing. */
    makes?: string | null | undefined;
    /** For one that moves things. */
    move?: Move | undefined;
};

type Followed = UnansweredWrite & { answer: PromiseWithResolvers<boolean> };

const UNANSWERED = new Set<Followed>();

// What was asked of the origin left behind holds up nothing of the next one.
onOriginLeft(() => {
    UNANSWERED.clear();
});

/** Holds up whoever needs the answer of a write, until what this answers is called with it. */
export function followWrite(write: UnansweredWrite): (taken: boolean) => void {
    const followed = { ...write, answer: Promise.withResolvers<boolean>() };
    const { workspaceId, makes, move } = write;

    if (makes !== null && makes !== undefined) {
        forgetMovesFrom(workspaceId, makes);
    }

    const kept = move === undefined ? null : keepMove(workspaceId, move);

    UNANSWERED.add(followed);

    return (taken) => {
        if (UNANSWERED.delete(followed) && kept !== null) {
            settleMove(kept, taken);
        }

        followed.answer.resolve(taken);
    };
}

async function pathOnceAnswered(ahead: Followed[], path: string): Promise<string | null> {
    const taken = await Promise.all(ahead.map(({ answer }) => answer.promise));

    return ahead.reduce<string | null>(
        (now, write, at) => (now === null ? null : write.pathAfter(now, taken[at] === true)),
        path,
    );
}

/**
 * Runs `work` on where `path` is now: after every move main took since the path was taken in hand
 * (`followingMoves`), and once main answered what is on its way and touches it; at once when
 * nothing does.
 * Answers nothing, without running it, when there is nothing there: the gesture that was refused
 * or took it away already said so.
 */
export function onceOnDisk<T>(
    workspaceId: string,
    path: string,
    work: (path: string) => Promise<T>,
): Promise<T | null> {
    const at = whereItIs(workspaceId, path);
    const ahead = [...UNANSWERED].filter(
        (each) => each.workspaceId === workspaceId && each.holdsUp(at),
    );

    if (ahead.length === 0) {
        return work(at);
    }

    // Asked again once answered: what was not on its way then may be by now.
    return followingMoves(async () => {
        const now = await pathOnceAnswered(ahead, at);

        return now === null ? null : onceOnDisk(workspaceId, now, work);
    });
}
