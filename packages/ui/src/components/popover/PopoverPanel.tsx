import { Popover as PopoverPrimitive } from 'radix-ui';
import type { PropsWithChildren } from 'react';

import { cn } from '../../lib/cn.js';
import { HeaderActionsContext } from '../collapsible/CollapsibleHeader.js';

/** Air a panel keeps to the edges of the window: a control gap. */
const WINDOW_MARGIN = 8;

/**
 * A panel is a small form, or the record the bell opens: as wide as a floating notice, and far
 * enough from its 16 px trigger to stand 8 px above the status line that holds it.
 */
const SHAPES = {
    form: { box: 'w-80 p-3', offset: 4 },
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
    shape?: keyof typeof SHAPES | undefined;
    /** The edge of the trigger it opens on; a trigger beside an editor opens toward it. */
    side?: 'bottom' | 'left' | 'right' | 'top' | undefined;
}>;

/** What the popover opens: a small form, named so it can be reached without seeing it. */
export function PopoverPanel({
    align = 'start',
    autofocus = true,
    children,
    label,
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
                onOpenAutoFocus={(event) => {
                    if (!autofocus) {
                        event.preventDefault();
                    }
                }}
                role="dialog"
                side={side}
                sideOffset={SHAPES[shape].offset}
            >
                <HeaderActionsContext value={false}>{children}</HeaderActionsContext>
            </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
    );
}
