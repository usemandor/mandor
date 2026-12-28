import type { ChangeDiff, ChangeDiffRequest } from '../changes/change-diff.js';
import type { ChangeDetail, ChangeReadRequest } from '../changes/change-read.js';
import type {
    ChangesRestoreRequest,
    ChangeUndoRequest,
    UndoAnswer,
} from '../changes/change-undo.js';
import type { ChangeList, ChangesListRequest } from '../changes/changes-list.js';
import type { ChangesPending, ChangesPendingRequest } from '../changes/changes-pending.js';
import type { Result } from '../result/result.js';

/**
 * The history of an origin as the renderer reaches it. Going back is always a new change on
 * top: nothing here rewrites what was saved, and no value of a secret variable crosses.
 */
export type ChangesArea = {
    list: (input: ChangesListRequest) => Promise<Result<ChangeList>>;
    read: (input: ChangeReadRequest) => Promise<Result<ChangeDetail>>;
    /** One thing of a change, line by line against what there was before it. */
    diff: (input: ChangeDiffRequest) => Promise<Result<ChangeDiff>>;
    /** Restores or reverts one change, all of it or one thing of it. */
    undo: (input: ChangeUndoRequest) => Promise<Result<UndoAnswer>>;
    /** Brings back what was just deleted in the open origin. */
    restore: (input: ChangesRestoreRequest) => Promise<Result<UndoAnswer>>;
    /** What an origin holds that emptying or removing it would take. */
    pending: (input: ChangesPendingRequest) => Promise<Result<ChangesPending>>;
    /** Told when the history of the open origin gained a change. Answers how to stop hearing. */
    onMoved: (handler: () => void) => () => void;
};
