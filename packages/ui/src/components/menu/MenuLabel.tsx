import { DropdownMenu } from 'radix-ui';
import type { PropsWithChildren } from 'react';

/** The name over the lines of a menu: said quietly, and not one of the lines to choose. */
export function MenuLabel({ children }: PropsWithChildren) {
    return (
        <DropdownMenu.Label
            className="flex h-row-xs items-center px-2 text-xs text-text-secondary"
            data-part="menu-label"
        >
            {children}
        </DropdownMenu.Label>
    );
}
