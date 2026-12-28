import { ContextMenu as ContextMenuPrimitive } from 'radix-ui';
import type { PropsWithChildren } from 'react';

import { useMenuContext } from './menu-context.js';

type ContextMenuItemProps = PropsWithChildren<{
    disabled?: boolean | undefined;
    onSelect: () => void;
}>;

/**
 * One command opened at the pointer, cut like a line of `Menu` so the two menus of the window
 * stand at the same height and in the same type. Text only: the menu is sized to its words and
 * draws no columns, so nothing marks a line and nothing sits ahead of the text.
 */
export function ContextMenuItem({ children, disabled, onSelect }: ContextMenuItemProps) {
    const { choose } = useMenuContext();

    return (
        <ContextMenuPrimitive.Item
            className="flex h-control cursor-pointer items-center outline-none gap-gap-icon-text rounded-md px-2 text-sm data-disabled:cursor-not-allowed data-disabled:text-text-disabled data-highlighted:bg-surface-selected"
            data-part="context-menu-item"
            disabled={disabled === true}
            onSelect={() => {
                choose(onSelect);
            }}
        >
            {children}
        </ContextMenuPrimitive.Item>
    );
}
