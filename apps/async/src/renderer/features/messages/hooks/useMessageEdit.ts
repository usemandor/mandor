import { useFailureToast } from '@mandor/shell';

import { noteFailedWrite } from '../../../sheet/lib/sheet-write-failures.js';
import type { HeldMessage } from '../lib/held-message.js';
import { scheduleMessageWrite } from '../lib/pending-message-write.js';

/** A change to the message, on its way to the file; `keep` hears of it first. */
export function useMessageEdit(
    resource: string,
    message: HeldMessage,
    keep: () => void,
): (changes: Partial<HeldMessage>) => void {
    const notifyFailure = useFailureToast();

    return (changes) => {
        keep();
        scheduleMessageWrite(resource, { ...message, ...changes }, (code) => {
            noteFailedWrite(resource);
            notifyFailure(code);
        });
    };
}
