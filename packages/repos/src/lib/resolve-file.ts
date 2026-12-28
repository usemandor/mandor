import type { ErrorCode } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';

import { conflictsPageStore } from './conflicts-page-store.js';
import { nextPending } from './next-pending.js';
import { standingPicks } from './standing-picks.js';

/**
 * Answers a file with what was picked. The page moves on to the next one at once and shows this
 * one answered; main writes behind. A refusal brings the file back with its picks, and its code
 * is what the caller says.
 */
export async function resolveFile(id: string): Promise<ErrorCode | undefined> {
    const { details, picks, known, sent, hold, release, setResultView } =
        conflictsPageStore.getState();
    const { conflicts, showConflict } = shellStore.getState();

    if (sent.includes(id)) {
        return undefined;
    }

    const waiting = conflicts.filter((each) => !sent.includes(each.id));

    hold(id);
    setResultView(false);
    showConflict(nextPending(known, waiting, id) ?? id);

    const answer = await bridge.conflict.resolve({ id, ...standingPicks(details[id], picks[id]) });

    release(id);

    if (!answer.ok) {
        showConflict(id);

        return answer.error.code;
    }

    const { conflicts: now, setConflicts } = shellStore.getState();

    setConflicts(now.filter((each) => each.id !== id));

    return undefined;
}
