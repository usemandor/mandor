import type { NoticeOutbox } from '../notice/raise-notice.js';

/** Says that the app could not go back to where it was left, and is in `Local` instead. */
export function tellLostOrigin(outbox: Pick<NoticeOutbox, 'raise'>, lost: boolean): void {
    if (lost) {
        outbox.raise('origin-not-reopened', 'warning');
    }
}
