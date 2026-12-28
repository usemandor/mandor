import type { Origin } from '@mandor/schema';

import { OriginConfirmDialog } from './OriginConfirmDialog.js';

type EmptyOriginDialogProps = {
    origin: Origin | null;
    onCancel: () => void;
    onConfirm: (origin: Origin) => void;
};

/**
 * Emptying an origin takes its workspaces and global variables and can be taken back from its
 * history, so the dialog says what goes and asks for a click.
 */
export function EmptyOriginDialog({ origin, onCancel, onConfirm }: EmptyOriginDialogProps) {
    return (
        <OriginConfirmDialog
            action="empty"
            onCancel={onCancel}
            onConfirm={onConfirm}
            origin={origin}
        />
    );
}
