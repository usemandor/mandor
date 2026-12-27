import { Collapsible as CollapsiblePrimitive } from 'radix-ui';
import type { PropsWithChildren } from 'react';
import { ChevronRightIcon } from '@mandor/icons';

import { useRemembered } from '../../hooks/useRemembered.js';

type DisclosureProps = PropsWithChildren<{
    /** Something inside already holds a value: hiding it would hide what the form sends. */
    defaultOpen?: boolean | undefined;
    label: string;
    /** Which block it is, where several of a tab share a label. */
    name?: string | undefined;
}>;

/**
 * The part of a form that most readers never need, folded under one quiet line until asked
 * for. The line is a button, not a heading: it reads one step quieter than the fields, and its
 * chevron turns with it the way the header of a region does, by the rule in `runtime.css`.
 * Whether it is open is view state of the form; the owner only says how it starts.
 */
export function Disclosure({ children, defaultOpen = false, label, name }: DisclosureProps) {
    const [open, setOpen] = useRemembered(`disclosure:${name ?? label}`, defaultOpen);

    return (
        <CollapsiblePrimitive.Root
            className="flex min-w-0 flex-col gap-gap-group"
            data-part="disclosure"
            onOpenChange={setOpen}
            open={open}
        >
            <CollapsiblePrimitive.Trigger
                className="flex w-fit cursor-pointer items-center gap-gap-icon-text rounded-sm border border-transparent bg-transparent text-sm font-semibold text-text-secondary hover:text-text-primary"
                data-focus-frame=""
            >
                <span
                    className="flex shrink-0 items-center transition-transform duration-fast"
                    data-part="collapsible-chevron"
                >
                    <ChevronRightIcon size="sm" />
                </span>
                {label}
            </CollapsiblePrimitive.Trigger>
            <CollapsiblePrimitive.Content
                className="flex min-w-0 flex-col gap-gap-group"
                data-part="disclosure-body"
            >
                {children}
            </CollapsiblePrimitive.Content>
        </CollapsiblePrimitive.Root>
    );
}
