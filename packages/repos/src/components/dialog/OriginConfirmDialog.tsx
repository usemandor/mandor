import { useMessages } from '@mandor/i18n';
import type { Origin } from '@mandor/schema';
import { ConfirmDialog } from '@mandor/ui';

import { useOriginStake } from '../../hooks/useOriginStake.js';
import { ASKS_NAME, ORIGIN_BODY, type OriginAction } from '../../lib/origin-question.js';

type OriginConfirmDialogProps = {
    action: OriginAction;
    origin: Origin | null;
    onCancel: () => void;
    onConfirm: (origin: Origin) => void;
};

/**
 * The question both things that take work out of an origin ask: what goes, said with its
 * numbers, and the name typed by hand only for what cannot be taken back. The action picks the
 * words; open while an origin is named and what it holds has been read.
 */
export function OriginConfirmDialog({
    action,
    origin,
    onCancel,
    onConfirm,
}: OriginConfirmDialogProps) {
    const messages = useMessages('origins');
    const stake = useOriginStake(origin);

    if (origin === null || stake === null) {
        return null;
    }

    return (
        // modal-policy: irreversible-confirmation — removing is; emptying is asked the same way.
        <ConfirmDialog
            cancelLabel={messages('cancel')}
            confirmLabel={messages(`${action}Confirm`, { name: origin.name })}
            confirmationLabel={messages('removeAsk', { name: origin.name })}
            confirmationName={ASKS_NAME[action] ? origin.name : undefined}
            description={ORIGIN_BODY[action](messages, { origin, stake })}
            onCancel={onCancel}
            onConfirm={() => {
                onConfirm(origin);
            }}
            onOpenChange={(open) => {
                if (!open) {
                    onCancel();
                }
            }}
            open
            title={messages(`${action}Title`, { name: origin.name })}
        />
    );
}
