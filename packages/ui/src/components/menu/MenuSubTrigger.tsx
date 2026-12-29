import { ChevronRightIcon } from '@mandor/icons';
import { DropdownMenu } from 'radix-ui';
import type { PropsWithChildren } from 'react';

/** The line that opens more lines beside the menu, told by the chevron at its end. */
export function MenuSubTrigger({ children }: PropsWithChildren) {
    return (
        <DropdownMenu.SubTrigger
            className="flex h-control cursor-pointer items-center outline-none gap-gap-icon-text rounded-md px-2 text-sm data-highlighted:bg-surface-selected aria-expanded:bg-surface-selected"
            data-part="menu-item"
        >
            {children}
            <span className="ms-auto flex items-center ps-2 text-text-secondary">
                <ChevronRightIcon size="sm" />
            </span>
        </DropdownMenu.SubTrigger>
    );
}
