import { DropdownMenu } from 'radix-ui';
import type { PropsWithChildren } from 'react';

/** Air a list keeps to the edges of the window: a control gap. */
const WINDOW_MARGIN = 8;

type MenuContentProps = PropsWithChildren<{
    /**
     * The edge of the trigger the list lines up with, no narrower than it: for a trigger that says
     * the current choice, so the chosen line sits under what said it. One that stands at the end
     * of its row takes `end`, and its list stays inside what holds the row.
     */
    fitTrigger?: 'end' | 'start' | undefined;
}>;

/**
 * The surface that carries the lines of a `Menu`: one portal, one alignment and one chrome for
 * every menu in the window, so no caller repeats the box the lines sit in.
 *
 * Closing gives the focus back to the trigger, unless the line chosen already gave it to
 * something else —the field it opened— which keeps it: taking it back would commit that field
 * before anyone typed in it.
 */
export function MenuContent({ children, fitTrigger }: MenuContentProps) {
    return (
        <DropdownMenu.Portal>
            <DropdownMenu.Content
                align={fitTrigger ?? 'center'}
                className="z-dropdown rounded-panel border border-border-subtle bg-surface-raised p-1 text-text-primary shadow-popover"
                collisionPadding={WINDOW_MARGIN}
                data-fit-trigger={fitTrigger}
                data-part="menu-content"
                onCloseAutoFocus={(event) => {
                    const held = document.activeElement;

                    // Something took the focus when the menu let it go, rather than nothing holding it.
                    if (held !== null && held !== document.body) {
                        event.preventDefault();
                    }
                }}
                sideOffset={4}
            >
                {children}
            </DropdownMenu.Content>
        </DropdownMenu.Portal>
    );
}
