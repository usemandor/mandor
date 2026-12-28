import type { ConflictChangedPush } from '../conflict/conflict-changed.js';
import type { ConflictDetail, ConflictReadRequest } from '../conflict/conflict-detail.js';
import type { ConflictSummary } from '../conflict/conflict-summary.js';
import type { ConflictResolveRequest } from '../conflict/conflict-resolve.js';
import type { Empty, Result } from '../result/result.js';

/**
 * The clashes the open origin keeps for a person. The window lists them, opens one with its
 * questions, answers one, and hears when the list changes.
 */
export type ConflictArea = {
    /** Every clash that still has a question left. One that has none is gone from the list. */
    list: () => Promise<Result<ConflictSummary[]>>;
    /** One clash with its questions, worked out again from the file as it is on disk now. */
    read: (input: ConflictReadRequest) => Promise<Result<ConflictDetail>>;
    /** Writes the sides picked of a clash and closes it. A side missing anywhere refuses it. */
    resolve: (input: ConflictResolveRequest) => Promise<Result<Empty>>;
    /** A clash was kept or went away: whoever shows the list asks again. */
    onChanged: (handler: (push: ConflictChangedPush) => void) => () => void;
};
