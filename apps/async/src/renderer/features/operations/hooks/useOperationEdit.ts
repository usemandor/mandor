import type { OperationItem } from '@mandor/schema';
import { useFailureToast } from '@mandor/shell';

import { noteFailedWrite } from '../../../sheet/lib/sheet-write-failures.js';
import { scheduleOperationWrite } from '../lib/pending-operation-write.js';

/** A change to the operation, on its way to the file; `keep` hears of it first. */
export function useOperationEdit(
    resource: string,
    operation: OperationItem,
    keep: () => void,
): (changes: Partial<OperationItem>) => void {
    const notifyFailure = useFailureToast();

    return (changes) => {
        keep();
        scheduleOperationWrite(resource, { ...operation, ...changes }, (code) => {
            noteFailedWrite(resource);
            notifyFailure(code);
        });
    };
}
