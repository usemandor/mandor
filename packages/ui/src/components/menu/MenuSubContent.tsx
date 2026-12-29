import { DropdownMenu } from 'radix-ui';
import type { PropsWithChildren } from 'react';

/** The surface of the lines a `MenuSubTrigger` opens: the same box as the menu they hang from. */
export function MenuSubContent({ children }: PropsWithChildren) {
    return (
        <DropdownMenu.Portal>
            <DropdownMenu.SubContent
                className="z-dropdown rounded-panel border border-border-subtle bg-surface-raised p-1 text-text-primary shadow-popover"
                collisionPadding={8}
                data-part="menu-content"
                sideOffset={4}
            >
                {children}
            </DropdownMenu.SubContent>
        </DropdownMenu.Portal>
    );
}
