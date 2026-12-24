import { Popover as PopoverPrimitive } from 'radix-ui';
import type { PropsWithChildren } from 'react';

/** Air the list keeps to the edges of the window: a control gap. */
const WINDOW_MARGIN = 8;

type PopoverListProps = PropsWithChildren<{
    /** How the field that walks the list points at it. */
    id: string;
    label: string;
    /** The pane the list may not leave, so it covers nothing that stands beside it. */
    within?: Element | null | undefined;
}>;

/**
 * A list hung from a field by way of the `Popover` that carries it: under the field, or over it
 * where there is more room, as wide as the field and never taller than what is left of its pane
 * or of the window. It takes neither the focus nor the press on a line: the field keeps the
 * keyboard and walks it.
 */
export function PopoverList({ children, id, label, within }: PopoverListProps) {
    return (
        <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content
                align="start"
                aria-label={label}
                className="z-dropdown overflow-y-auto rounded-panel border border-border-subtle bg-surface-raised p-1 text-sm text-text-primary shadow-popover"
                collisionBoundary={within ?? []}
                collisionPadding={WINDOW_MARGIN}
                data-part="popover-list"
                id={id}
                onMouseDown={(event) => {
                    event.preventDefault();
                }}
                onOpenAutoFocus={(event) => {
                    event.preventDefault();
                }}
                role="listbox"
                sideOffset={4}
            >
                {children}
            </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
    );
}
