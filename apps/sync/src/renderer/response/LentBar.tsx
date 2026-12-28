import { useMessages } from '@mandor/i18n';
import { Button } from '@mandor/ui';

type LentBarProps = {
    /** The level the response is written on. */
    level: string;
    /** Absent for one set aside here: taking it back comes before rewriting it. */
    onWriteOwn?: (() => void) | undefined;
};

/** Says that what is read below is taken from above, and offers to write one here instead. */
export function LentBar({ level, onWriteOwn }: LentBarProps) {
    const labels = useMessages('requests');

    return (
        <div
            className="flex h-section shrink-0 items-center gap-gap-icon-text px-pad-panel text-xs text-text-secondary"
            data-part="lent-bar"
        >
            <span className="min-w-0 flex-1 truncate">
                {labels('requestResponseLent', { name: level })}
            </span>
            <ChangeHere onWriteOwn={onWriteOwn} />
        </div>
    );
}

function ChangeHere({ onWriteOwn }: Pick<LentBarProps, 'onWriteOwn'>) {
    const labels = useMessages('requests');

    if (onWriteOwn === undefined) {
        return null;
    }

    return (
        <Button className="shrink-0 px-0 text-xs" onClick={onWriteOwn} size="sm" variant="link">
            {labels('requestResponseChangeHere')}
        </Button>
    );
}
