import { Slot, Tooltip as TooltipPrimitive } from 'radix-ui';
import type { ComponentProps, ReactElement } from 'react';

import { addsToControl } from './adds-to-control.js';
import { focusShowsOn } from './focus-shows-on.js';

/** A text the control cuts is read, not explained: it comes sooner than what a button does. */
const CUT_TEXT_DELAY_MS = 400;

type TooltipProps = {
    children: ReactElement;
    content: string;
    /** For a text shown for something other than the pointer or the focus of its control. */
    onOpenChange?: ((open: boolean) => void) | undefined;
    open?: boolean | undefined;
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
 */
export function Tooltip({ children, content, onOpenChange, open, whenCut = false }: TooltipProps) {
    // Handed only when the caller holds the text open: without them the library does.
    const held = open === undefined ? {} : { open };
    const heard = onOpenChange === undefined ? {} : { onOpenChange };

    const read = whenCut ? { delayDuration: CUT_TEXT_DELAY_MS } : {};

    return (
        // A text that repeats a cut one goes with the pointer: held open under it, it would lie over
        // the row beside and take the click aimed there.
        <TooltipPrimitive.Root {...held} {...heard} {...read} disableHoverableContent={whenCut}>
            <TooltipPrimitive.Trigger asChild>
                <HeardControl whenCut={whenCut}>{children}</HeardControl>
            </TooltipPrimitive.Trigger>
            <TooltipPrimitive.Portal>
                <TooltipPrimitive.Content
                    className="z-tooltip max-w-70 rounded-md border border-border-subtle bg-surface-raised px-2 py-1 text-xs break-words whitespace-pre-line text-text-primary shadow-popover"
                    data-part="tooltip"
                    sideOffset={4}
                >
                    {content}
                </TooltipPrimitive.Content>
            </TooltipPrimitive.Portal>
        </TooltipPrimitive.Root>
    );
}

type HeardControlProps = ComponentProps<typeof Slot.Root> & { whenCut: boolean };

/**
 * The control, and what the library hears of it. One wait serves every text of the window, and
 * the library skips it for the next one as soon as a text opens: a text it opened and nobody saw
 * would leave the others without theirs. So it hears only what may end in a text worth showing,
 * and it is always the library that closes it.
 *
 * A press ends the text and the wait for it. It is heard on its way down, before the control has
 * it: the trigger of a menu keeps the press to itself.
 */
function HeardControl({
    onClick,
    onFocus,
    onPointerDown,
    onPointerMove,
    whenCut,
    ...rest
}: HeardControlProps) {
    return (
        <Slot.Root
            {...rest}
            onClick={onClick}
            onFocus={(event) => {
                const { currentTarget } = event;

                if (focusShowsOn(currentTarget) && addsToControl(currentTarget, whenCut)) {
                    onFocus?.(event);
                }
            }}
            onPointerDownCapture={(event) => {
                onPointerDown?.(event);
                onClick?.(event);
            }}
            onPointerMove={(event) => {
                if (addsToControl(event.currentTarget, whenCut)) {
                    onPointerMove?.(event);
                }
            }}
        />
    );
}
