import { DropdownMenu } from 'radix-ui';
import { useState, type PropsWithChildren } from 'react';

import { MenuContext, useChosenCommand } from './menu-context.js';

type MenuProps = PropsWithChildren<{
    /** Whether its lines may carry a check. Without it, a line that asks for one draws plain. */
    checkable?: boolean | undefined;
}>;

/**
 * A bounded list of commands, written as the tree it is: a trigger, and a content that carries
 * the lines. The menu draws text and nothing else; the line that carries a choice wears it as
 * weight, and only when `checkable` lets a line ask for the mark. Any other mark — an icon at
 * the edge of a line, the keys that run it — is written by the caller inside the line, as a
 * sibling of the text. The line chosen runs as the menu closes: `useChosenCommand`.
 */
export function Menu({ checkable = false, children }: MenuProps) {
    const [open, setOpen] = useState(false);
    const chosen = useChosenCommand();

    return (
        <DropdownMenu.Root
            onOpenChange={(next) => {
                setOpen(next);
                chosen.run();
            }}
            open={open}
        >
            <MenuContext.Provider
                value={{
                    checkable,
                    choose: chosen.choose,
                }}
            >
                {children}
            </MenuContext.Provider>
        </DropdownMenu.Root>
    );
}
