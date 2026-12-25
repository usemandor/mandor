import { DropdownMenu } from 'radix-ui';
import type { ReactElement } from 'react';

import { Tooltip } from '../tooltip/Tooltip.js';

type MenuTriggerProps = {
    children: ReactElement;
    /** What the control says of itself on hover and focus, for one that shows no words. */
    tooltip?: string | undefined;
};

/**
 * Turns whatever is written inside it into the control that opens the menu around it.
 *
 * It draws nothing of its own: it hands the open, the keyboard and the accessible wiring to the
 * one control it wraps, which is what keeps the library that provides all of that from leaking
 * past `@mandor/ui`. The tooltip is asked here because the two have to hang from the same node:
 * one wrapped around this component from outside would never reach the control.
 */
export function MenuTrigger({ children, tooltip }: MenuTriggerProps) {
    const trigger = <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>;

    if (tooltip === undefined) {
        return trigger;
    }

    return <Tooltip content={tooltip}>{trigger}</Tooltip>;
}
