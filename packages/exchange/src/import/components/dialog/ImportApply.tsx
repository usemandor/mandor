import { useMessages } from '@mandor/i18n';
import { Button, DialogFooter } from '@mandor/ui';

import type { ImportRefusal } from '../../hooks/useImportAdd.js';
import { ImportRefused } from './ImportRefused.js';

type ImportApplyProps = {
    onApply: () => void;
    /** Why the last documents added did not enter the list. */
    refused: ImportRefusal | null;
    shown: boolean;
    /** Whether it was pressed and waits for the last document to be read. */
    waiting: boolean;
};

/**
 * The one action of the dialog, there once there are documents, and where the keyboard starts:
 * marked or not, pressing it is never refused.
 */
export function ImportApply({ onApply, refused, shown, waiting }: ImportApplyProps) {
    const messages = useMessages('import');

    if (!shown) {
        return null;
    }

    return (
        <DialogFooter>
            <div className="me-auto min-w-0">
                <ImportRefused refused={refused} />
            </div>
            <Button autoFocus loading={waiting} onClick={onApply} variant="primary">
                {messages('import')}
            </Button>
        </DialogFooter>
    );
}
