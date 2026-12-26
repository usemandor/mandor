import type { PropsWithChildren } from 'react';

type DialogFooterProps = PropsWithChildren;

/**
 * Where a dialog ends: its actions, against the closing edge. No line separates it from the body,
 * the air above the buttons already does; under them it keeps the air the dialog has at its other
 * edges, so nothing around it writes a margin.
 */
export function DialogFooter({ children }: DialogFooterProps) {
    return (
        <footer
            className="flex shrink-0 items-center justify-end gap-gap-control px-pad-dialog pb-pad-dialog"
            data-part="dialog-footer"
        >
            {children}
        </footer>
    );
}
