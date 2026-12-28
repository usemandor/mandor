import { useMessages } from '@mandor/i18n';
import { ArrowOutboundIcon, CheckIcon } from '@mandor/icons';

type ChangePendingProps = { pending: number | null };

/** How much is still to be synced. An origin that syncs with none says nothing. */
export function ChangePending({ pending }: ChangePendingProps) {
    const messages = useMessages('changes');

    if (pending === null) {
        return null;
    }

    return (
        <p
            className="flex shrink-0 items-center gap-gap-icon-text border-t border-border-subtle p-pad-panel text-xs text-text-secondary"
            data-part="change-pending"
        >
            <PendingMark pending={pending} />
            <span className="min-w-0 truncate">
                {pending === 0 ? messages('allSynced') : messages('pending', { count: pending })}
            </span>
        </p>
    );
}

function PendingMark({ pending }: { pending: number }) {
    if (pending === 0) {
        return <CheckIcon size="sm" />;
    }

    return <ArrowOutboundIcon size="sm" />;
}
