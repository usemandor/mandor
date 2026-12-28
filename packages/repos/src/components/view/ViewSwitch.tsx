import type { PropsWithChildren } from 'react';

type ViewSwitchProps = PropsWithChildren<{ label: string }>;

/** The ways of looking at what is on screen, one of them pressed. */
export function ViewSwitch({ children, label }: ViewSwitchProps) {
    return (
        <div
            aria-label={label}
            className="flex shrink-0 items-center gap-gap-tight"
            data-part="view-switch"
            role="group"
        >
            {children}
        </div>
    );
}
