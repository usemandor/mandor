import { onOriginLeft } from '../origin/origin-scope.js';

/** What a write that moves things leaves behind for paths asked for before it. */
export type Move = {
    /** Where such a path is, once main took the move. */
    movedTo: (path: string) => string;
    /** Whether something made at `path` takes a place the move left. */
    isLeftAt: (path: string) => boolean;
};

/** `takenAt` is the moment main took it; none while it is not answered. */
export type KeptMove = { workspaceId: string; move: Move; takenAt: number | null };

/** The moves asked of main, in order: a path asked for before one it took follows it. */
const MOVES = new Set<KeptMove>();

/** Who holds a path in hand, by the moment it asked: the first one here is the oldest. */
const ASKED = new Set<number>();

let moment = 0;

// What was asked of the origin left behind holds up nothing of the next one.
onOriginLeft(() => {
    MOVES.clear();
    ASKED.clear();
});

/**
 * Says a path is in hand from now until what this answers is called: the moves main takes
 * meanwhile are kept, so the path still leads to the thing. With nobody holding one, a move
 * is forgotten as it lands.
 */
export function holdPaths(): () => void {
    moment += 1;

    const asked = moment;

    ASKED.add(asked);

    return () => {
        ASKED.delete(asked);
        forgetMovesNobodyNeeds();
    };
}

/** `holdPaths` for as long as `work` takes, however long it waits for its turn. */
export async function followingMoves<T>(work: () => Promise<T>): Promise<T> {
    const release = holdPaths();

    try {
        return await work();
    } finally {
        release();
    }
}

export function keepMove(workspaceId: string, move: Move): KeptMove {
    const kept = { workspaceId, move, takenAt: null };

    MOVES.add(kept);

    return kept;
}

export function settleMove(kept: KeptMove, taken: boolean): void {
    if (!taken) {
        MOVES.delete(kept);

        return;
    }

    moment += 1;
    kept.takenAt = moment;
    forgetMovesNobodyNeeds();
}

/** What is made at a path now is not what was moved away from there. */
export function forgetMovesFrom(workspaceId: string, made: string): void {
    for (const kept of MOVES) {
        if (kept.workspaceId === workspaceId && kept.move.isLeftAt(made)) {
            MOVES.delete(kept);
        }
    }
}

/** Where `path` is after every move main took and somebody still needs. */
export function whereItIs(workspaceId: string, path: string): string {
    let now = path;

    for (const { move, takenAt, workspaceId: of } of MOVES) {
        if (takenAt !== null && of === workspaceId) {
            now = move.movedTo(now);
        }
    }

    return now;
}

/** A move landed before the oldest holder asked is one every path in hand already knows of. */
function forgetMovesNobodyNeeds(): void {
    const oldest = ASKED.values().next().value ?? Infinity;

    for (const kept of MOVES) {
        if (kept.takenAt !== null && kept.takenAt < oldest) {
            MOVES.delete(kept);
        }
    }
}
