import type { ComponentProps, PropsWithChildren } from 'react';

type CornerCardProps = PropsWithChildren<{
    label: string;
    /** On its way out: it fades where it stands and takes no more clicks. */
    leaving?: boolean | undefined;
    ref?: ComponentProps<'section'>['ref'];
}>;

/**
 * One surface of the bottom corner of the window, drawn as a notice is; `CornerStack` puts it
 * there.
 */
export function CornerCard({ children, label, leaving = false, ref }: CornerCardProps) {
    return (
        <section
            aria-label={label}
            className="flex w-toast min-h-0 flex-col overflow-hidden rounded-panel border border-border-subtle bg-surface-raised text-text-primary shadow-popover"
            data-part="corner-card"
            data-state={leaving ? 'closed' : 'open'}
            ref={ref}
            tabIndex={-1}
        >
            {children}
        </section>
    );
}
