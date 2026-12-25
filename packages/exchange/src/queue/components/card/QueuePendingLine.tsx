import { CircleIcon, LoadingIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { ImportRow } from '@mandor/ipc';
import { cn, RowLabel } from '@mandor/ui';

type QueuePendingLineProps = {
    row: ImportRow;
};

/** A document that waits, an empty circle, or one being written, a ring that turns. */
export function QueuePendingLine({ row }: QueuePendingLineProps) {
    const messages = useMessages('import');
    const running = row.state === 'running';
    const Glyph = running ? LoadingIcon : CircleIcon;

    return (
        <li
            className="flex min-h-crumb shrink-0 items-center gap-gap-icon-text border border-transparent ps-2.5 pe-1 text-sm"
            data-part="queue-row"
            data-state={row.state}
        >
            <span
                aria-hidden="true"
                className="flex size-4 shrink-0 items-center justify-center text-text-secondary"
                data-spin={running ? '' : undefined}
            >
                <Glyph size="sm" />
            </span>
            <RowLabel className={cn(!running && 'text-text-secondary')}>{row.name}</RowLabel>
            <span className="sr-only">{messages(running ? 'queue.running' : 'queue.waiting')}</span>
        </li>
    );
}
