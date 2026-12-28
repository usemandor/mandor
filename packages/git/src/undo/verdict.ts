import type { ChangedFile } from '../history/history-entry.js';
import type { UndoBlockReason } from './undo-result.js';

/** What taking one file back asks for, from the text it has today. */
export type Verdict = 'bring-back' | 'delete' | 'merge' | 'nothing' | UndoBlockReason;

type Judge = (file: ChangedFile, now: string | null) => Verdict;

/** Each side is told by the id git gives its text: same id, same text. */
const JUDGES: Record<ChangedFile['status'], Judge> = {
    deleted: (file, now) => {
        if (now === null) {
            return 'bring-back';
        }

        return now === file.before ? 'nothing' : 'occupied';
    },
    added: (file, now) => {
        if (now === null) {
            return 'nothing';
        }

        return now === file.after ? 'delete' : 'changed-since';
    },
    modified: (file, now) => {
        if (now === file.before) {
            return 'nothing';
        }

        if (now === file.after) {
            return 'bring-back';
        }

        // Deleted since: taking the edit back would bring back what the person removed.
        return now === null ? 'changed-since' : 'merge';
    },
};

export function verdictOf(file: ChangedFile, now: string | null): Verdict {
    return JUDGES[file.status](file, now);
}
