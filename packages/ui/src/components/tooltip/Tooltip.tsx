import { Tooltip as TooltipPrimitive } from 'radix-ui';
import type { FocusEvent, ReactElement } from 'react';

type TooltipProps = {
    children: ReactElement;
    content: string;
};

/** Keeps the text shut when the focus lands where the window draws none. */
function onlyWhereFocusShows(event: FocusEvent<HTMLElement>): void {
    if (event.currentTarget.matches(':focus:not(:focus-visible)')) {
        event.preventDefault();
    }
}

/**
 * Shows short explanatory text without adding a focusable surface.
 *
 * The text is text and nothing else. A tooltip that accepted a tree would be a second, smaller
 * window with no way in from the keyboard: whatever were put inside it could not be reached,
 * clicked or read out, and the first control someone hid in one would be a control nobody has.
 *
 * The focus opens it where the focus shows, for whoever walks the window with the keyboard. A
 * dialog closed with the pointer gives the focus back to the button that opened it, and nobody
 * asked that button what it does: the pointer is somewhere else.
 */
export function Tooltip({ children, content }: TooltipProps) {
    return (
        <TooltipPrimitive.Root>
            <TooltipPrimitive.Trigger asChild onFocus={onlyWhereFocusShows}>
                {children}
            </TooltipPrimitive.Trigger>
            <TooltipPrimitive.Portal>
                <TooltipPrimitive.Content
                    className="z-tooltip max-w-70 rounded-md border border-border-subtle bg-surface-raised px-2 py-1 text-xs break-words text-text-primary shadow-popover"
                    data-part="tooltip"
                    sideOffset={4}
                >
                    {content}
                </TooltipPrimitive.Content>
            </TooltipPrimitive.Portal>
        </TooltipPrimitive.Root>
    );
}
