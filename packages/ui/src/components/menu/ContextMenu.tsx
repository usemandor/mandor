import { ContextMenu as ContextMenuPrimitive } from 'radix-ui';
import type { PropsWithChildren } from 'react';

import { MenuContext, useChosenCommand } from './menu-context.js';

/**
 * The commands of a surface, at the pointer. The same parts as `Menu`, but there is no button to
 * hang from: the child of the trigger is the surface itself. The menu is sized to its text — the
 * minimum is the width of the shortest command word — and draws no columns, so its lines are
 * text only. As there, the line chosen runs as the menu closes: `useChosenCommand`.
 */
export function ContextMenu({ children }: PropsWithChildren) {
    const chosen = useChosenCommand();

    return (
        <ContextMenuPrimitive.Root
            onOpenChange={() => {
                chosen.run();
            }}
        >
            <MenuContext.Provider value={{ checkable: false, choose: chosen.choose }}>
                {children}
            </MenuContext.Provider>
        </ContextMenuPrimitive.Root>
    );
}
