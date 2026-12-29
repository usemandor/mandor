import { ContextMenu as ContextMenuPrimitive } from 'radix-ui';
import type { PropsWithChildren } from 'react';

import { keepTakenFocus } from './keep-taken-focus.js';

type ContextMenuContentProps = PropsWithChildren<{
    /** Where the focus goes as it closes, for a menu that was not opened from what holds it. */
    onCloseAutoFocus?: ((event: Event) => void) | undefined;
}>;

/** The surface that carries the lines opened at the pointer, sized to its text. */
export function ContextMenuContent({
    children,
    onCloseAutoFocus = keepTakenFocus,
}: ContextMenuContentProps) {
    return (
        <ContextMenuPrimitive.Portal>
            <ContextMenuPrimitive.Content
                className="z-dropdown rounded-panel border border-border-subtle bg-surface-raised p-1 text-text-primary shadow-popover"
                data-part="context-menu-content"
                onCloseAutoFocus={onCloseAutoFocus}
            >
                {children}
            </ContextMenuPrimitive.Content>
        </ContextMenuPrimitive.Portal>
    );
}
