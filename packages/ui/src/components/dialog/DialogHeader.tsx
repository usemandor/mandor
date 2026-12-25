import type { PropsWithChildren } from 'react';

type DialogHeaderProps = PropsWithChildren;

/**
 * Where a dialog is titled, one for the dialog that holds a form and the one that asks, so the two
 * titles can never stand at different heights. Its insets are worked out in `runtime.css` from the
 * scale: the title keeps from the top the air the dialog has at its sides, and leaves the corner
 * the way out stands in clear.
 */
export function DialogHeader({ children }: DialogHeaderProps) {
    return (
        <header className="min-w-0" data-part="dialog-header">
            {children}
        </header>
    );
}
