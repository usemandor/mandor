import type { MessageItem } from '@mandor/schema';
import { useFailureToast } from '@mandor/shell';

import { noteFailedWrite } from '../../../sheet/lib/sheet-write-failures.js';
import { scheduleMessageWrite } from '../lib/pending-message-write.js';

/** A change to the message, on its way to the file; `keep` hears of it first. */
export function useMessageEdit(
    resource: string,
    message: MessageItem,
    keep: () => void,
): (changes: Partial<MessageItem>) => void {
    const notifyFailure = useFailureToast();

    return (changes) => {
        keep();
        scheduleMessageWrite(resource, { ...message, ...changes }, (code) => {
            noteFailedWrite(resource);
            notifyFailure(code);
        });
    };
}
