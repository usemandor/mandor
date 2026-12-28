import { cn } from '@mandor/ui';

type ChangeDotProps = { selected: boolean };

/** The place of a change on the line that joins the changes of a day. */
export function ChangeDot({ selected }: ChangeDotProps) {
    return (
        <span
            aria-hidden
            className="relative flex w-4 shrink-0 items-center justify-center self-stretch"
            data-part="change-dot"
        >
            <span className="absolute inset-y-0 w-px bg-border-subtle" />
            <span
                className={cn(
                    'relative size-2 rounded-full border',
                    selected
                        ? 'border-text-primary bg-text-primary'
                        : 'border-text-secondary bg-surface-card',
                )}
            />
        </span>
    );
}
