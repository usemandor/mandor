import { ContextMenu as ContextMenuPrimitive } from 'radix-ui';
import type { PropsWithChildren } from 'react';

import { keepTakenFocus } from './keep-taken-focus.js';

type ContextMenuContentProps = PropsWithChildren;

/** The surface that carries the lines opened at the pointer, sized to its text. */
export function ContextMenuContent({ children }: ContextMenuContentProps) {
    return (
        <ContextMenuPrimitive.Portal>
            <ContextMenuPrimitive.Content
                className="z-dropdown rounded-panel border border-border-subtle bg-surface-raised p-1 text-text-primary shadow-popover"
                data-part="context-menu-content"
                onCloseAutoFocus={keepTakenFocus}
            >
                {children}
            </ContextMenuPrimitive.Content>
        </ContextMenuPrimitive.Portal>
    );
}
