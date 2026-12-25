import type { ComponentProps, PropsWithChildren } from 'react';

type CornerCardProps = PropsWithChildren<{
    label: string;
    /** On its way out: it fades where it stands and takes no more clicks. */
    leaving?: boolean | undefined;
    ref?: ComponentProps<'section'>['ref'];
}>;

/**
 * A surface that stands in the bottom corner of the window, over the work and under the dialogs,
 * drawn as a notice is. The notices of that corner stack above it, however tall it gets.
 */
export function CornerCard({ children, label, leaving = false, ref }: CornerCardProps) {
    return (
        <section
            aria-label={label}
            className="flex w-toast flex-col overflow-hidden rounded-panel border border-border-subtle bg-surface-raised text-text-primary shadow-popover"
            data-part="corner-card"
            data-state={leaving ? 'closed' : 'open'}
            ref={ref}
            tabIndex={-1}
        >
            {children}
        </section>
    );
}
