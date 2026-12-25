import { useMessages } from '@mandor/i18n';
import { Button, DialogFooter } from '@mandor/ui';

type ImportApplyProps = {
    onApply: () => void;
    shown: boolean;
    /** Whether it was pressed and waits for the last document to be read. */
    waiting: boolean;
};

/**
 * The one action of the dialog, there once there are documents, and where the keyboard starts:
 * marked or not, pressing it is never refused.
 */
export function ImportApply({ onApply, shown, waiting }: ImportApplyProps) {
    const messages = useMessages('import');

    if (!shown) {
        return null;
    }

    return (
        <DialogFooter>
            <Button autoFocus loading={waiting} onClick={onApply} variant="primary">
                {messages('import')}
            </Button>
        </DialogFooter>
    );
}
