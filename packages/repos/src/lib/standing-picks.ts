import type { ConflictDetail, ConflictPick, ConflictResolveRequest } from '@mandor/ipc';

import type { FilePicks } from './conflicts-page-store.js';

/** The picks as a reading or an answer says them: by unit, with what each was picked over. */
export type StandingPicks = Pick<ConflictResolveRequest, 'picks' | 'seen'>;

/**
 * The picks that still answer the file as it reads: one whose question was asked again since,
 * over another text, waits for a new pick.
 */
export function standingPicks(
    detail: ConflictDetail | undefined,
    picks: FilePicks = {},
): StandingPicks {
    const standing = (detail?.units ?? []).flatMap(({ id, stamp }) => {
        const stored = picks[id];

        return stored?.over === stamp ? [{ id, pick: stored.pick, stamp }] : [];
    });

    return {
        picks: Object.fromEntries(
            standing.map(({ id, pick }): [string, ConflictPick] => [id, pick]),
        ),
        seen: Object.fromEntries(standing.map(({ id, stamp }) => [id, stamp])),
    };
}
