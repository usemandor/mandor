import { ChevronDownIcon } from '@mandor/icons';
import type { ComponentProps } from 'react';

import { cn } from '../../lib/cn.js';
import { useFieldWiring } from './field-wiring.js';
import { TRIGGER_BOX } from './Select.js';

type PickerButtonProps = ComponentProps<'button'>;

/**
 * The trigger of a list its owner draws, in the box of a `Select` and holding what is chosen. It
 * takes what a popover hands its trigger, as any button does, and what a field hands its control.
 */
export function PickerButton({ children, className, id, ...props }: PickerButtonProps) {
    const wiring = useFieldWiring({ id });

    return (
        <button
            aria-describedby={wiring.describedBy}
            {...props}
            className={cn(TRIGGER_BOX, 'cursor-pointer', className)}
            data-focus-frame=""
            data-part="picker-button"
            id={wiring.id}
            type="button"
        >
            <span className="flex min-w-0 items-center gap-gap-icon-text">{children}</span>
            <span aria-hidden="true" className="flex shrink-0 items-center text-text-secondary">
                <ChevronDownIcon size="sm" />
            </span>
        </button>
    );
}
