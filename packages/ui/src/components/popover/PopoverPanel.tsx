import { Popover as PopoverPrimitive } from 'radix-ui';
import type { PropsWithChildren } from 'react';

import { cn } from '../../lib/cn.js';
import { HeaderActionsContext } from '../collapsible/CollapsibleHeader.js';
import { RowNameProvider } from '../row/row-name.js';

/** Air a panel keeps to the edges of the window: a control gap. */
const WINDOW_MARGIN = 8;

/**
 * A panel is a small form, or the record the bell opens: as wide as a floating notice, and far
 * enough from its 16 px trigger to stand 8 px above the status line that holds it.
 */
const SHAPES = {
    // A list to choose from: as wide as its trigger and as tall as the room it has, from the sheet.
    choice: { box: 'flex flex-col p-1', offset: 4 },
    // A table of pairs, whose columns do not fit in a form.
    fields: { box: 'w-108 p-3', offset: 4 },
    form: { box: 'w-80 p-3', offset: 4 },
    // Rows of a list, each with a name, a line about it and where it is.
    list: { box: 'w-100 p-1', offset: 10 },
    record: { box: 'w-toast p-1', offset: 12 },
} as const;

type PopoverPanelProps = PropsWithChildren<{
    /** The edge of the trigger it lines up with. A trigger at the end of its row takes `end`. */
    align?: 'end' | 'start' | undefined;
    /**
     * Whether the panel takes the focus when it opens. A panel the user asked for takes it;
     * a panel the pointer opened leaves it where it was — the field under it is still being
     * typed into.
     */
    autofocus?: boolean | undefined;
    label: string;
    /**
     * Heard as the panel leaves; `true` says the focus was put somewhere else, and it does not
     * go back to the trigger.
     */
    onCloseFocus?: (() => boolean) | undefined;
    /** Says whether Escape was spent inside, which leaves the panel open: a step taken back. */
    onEscape?: (() => boolean) | undefined;
    shape?: keyof typeof SHAPES | undefined;
    /** The side of the trigger it opens on; a button of a rail opens toward what it acts on. */
    side?: 'left' | 'right' | undefined;
}>;

/** What the popover opens: a small form, named so it can be reached without seeing it. */
export function PopoverPanel({
    align = 'start',
    autofocus = true,
    children,
    label,
    onCloseFocus,
    onEscape,
    shape = 'form',
    side,
}: PopoverPanelProps) {
    return (
        <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content
                align={align}
                aria-label={label}
                className={cn(
                    'z-popover',
                    SHAPES[shape].box,
                    'rounded-panel border border-border-subtle bg-surface-raised shadow-popover',
                    'text-sm text-text-primary',
                )}
                collisionPadding={WINDOW_MARGIN}
                data-part="popover-panel"
                data-shape={shape}
                onCloseAutoFocus={(event) => {
                    if (onCloseFocus?.() === true) {
                        event.preventDefault();
                    }
                }}
                onEscapeKeyDown={(event) => {
                    if (onEscape?.() === true) {
                        event.preventDefault();
                    }
                }}
                onOpenAutoFocus={(event) => {
                    if (!autofocus) {
                        event.preventDefault();
                    }
                }}
                role="dialog"
                {...(side === undefined ? {} : { side })}
                sideOffset={SHAPES[shape].offset}
            >
                <HeaderActionsContext value={false}>
                    <RowNameProvider value={undefined}>{children}</RowNameProvider>
                </HeaderActionsContext>
            </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
    );
}
