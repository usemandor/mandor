import { useMessages } from '@mandor/i18n';
import { IconButton, Menu, MenuContent, MenuTrigger } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

type AddMenuProps = PropsWithChildren<{ tabIndex: number }>;

/**
 * The add of a line or of a bar: one button, and inside what it can make there. A press on it,
 * or on a line of its menu, is not one on the row that holds it.
 */
export function AddMenu({ children, tabIndex }: AddMenuProps) {
    const messages = useMessages('shell');

    return (
        <span
            data-part="add-menu"
            onClick={(event) => {
                event.stopPropagation();
            }}
            role="presentation"
        >
            <Menu>
                <MenuTrigger>
                    <IconButton icon="add" label={messages('add')} size="sm" tabIndex={tabIndex} />
                </MenuTrigger>
                <MenuContent>{children}</MenuContent>
            </Menu>
        </span>
    );
}
