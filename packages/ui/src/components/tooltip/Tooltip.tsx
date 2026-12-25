import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { useRef, useState, type ReactElement } from 'react';

import { onlyWhereFocusShows } from './focus-that-shows.js';

/** A control whose list is open: the list says what it is, and the text would lie over it. */
const OPENED = '[aria-haspopup][aria-expanded="true"]';

type TooltipProps = {
    children: ReactElement;
    content: string;
    /** For a text that repeats what the control reads: only while the control cuts it. */
    whenCut?: boolean | undefined;
};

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
 *
 * A press closes it, also one the control keeps to itself, as the trigger of a menu does.
 */
export function Tooltip({ children, content, whenCut = false }: TooltipProps) {
    const trigger = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);

    function onOpenChange(next: boolean): void {
        const node = trigger.current;
        const cut = node !== null && node.scrollWidth > node.clientWidth;
        const opened = node?.matches(OPENED) === true;

        setOpen(next && !opened && (!whenCut || cut));
    }

    return (
        <TooltipPrimitive.Root onOpenChange={onOpenChange} open={open}>
            <TooltipPrimitive.Trigger
                asChild
                onFocus={onlyWhereFocusShows}
                onPointerDown={() => {
                    setOpen(false);
                }}
                ref={trigger}
            >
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
