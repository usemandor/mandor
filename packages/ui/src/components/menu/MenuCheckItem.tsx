import { CheckIcon } from '@mandor/icons';
import { DropdownMenu } from 'radix-ui';
import type { PropsWithChildren } from 'react';

import { useMenuContext } from './menu-context.js';

type MenuCheckItemProps = PropsWithChildren<{
    checked: boolean;
    onSelect: () => void;
}>;

/**
 * A line of a menu that turns something on or off, with the box that says which way it stands:
 * for a list of things that stand together, where every line carries its box. A menu of one
 * choice among several marks it by weight instead (`MenuItem`).
 */
export function MenuCheckItem({ checked, children, onSelect }: MenuCheckItemProps) {
    const { choose } = useMenuContext();

    return (
        <DropdownMenu.CheckboxItem
            checked={checked}
            className="flex h-control cursor-pointer items-center outline-none gap-gap-icon-text rounded-md px-2 text-sm data-highlighted:bg-surface-selected"
            data-part="menu-item"
            onSelect={() => {
                choose(onSelect);
            }}
        >
            <span
                aria-hidden="true"
                className="flex size-icon-md shrink-0 items-center justify-center rounded-md border"
                data-part="checkbox"
                data-state={checked ? 'checked' : 'unchecked'}
            >
                <DropdownMenu.ItemIndicator>
                    <CheckIcon size="sm" />
                </DropdownMenu.ItemIndicator>
            </span>
            {children}
        </DropdownMenu.CheckboxItem>
    );
}
