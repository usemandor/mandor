import { Popover, PopoverPanel } from '@mandor/ui';
import { useRef, type PropsWithChildren } from 'react';

import type { HoverGrace } from '../../hooks/useHoverGrace.js';

type TokenPopoverProps = PropsWithChildren<{
    hover: HoverGrace;
    label: string;
    /** The panel was left with the focus still in it: the owner puts it back where it was. */
    onLeave?: (() => void) | undefined;
}>;

/**
 * The panel hung from a token of a field. It takes the focus only when the keyboard asked for
 * it — the surface under it is still being typed into — and it stays while the pointer crosses
 * to it. Once the focus is in it (the user asked for it, or clicked a value) it stays for as
 * long as the focus does, wherever the pointer goes.
 */
export function TokenPopover({ children, hover, label, onLeave }: TokenPopoverProps) {
    const panel = useRef<HTMLDivElement>(null);

    return (
        <Popover
            anchor={hover.anchor}
            modal={false}
            onOpenChange={(open) => {
                if (open) {
                    return;
                }

                const within = panel.current?.contains(document.activeElement) === true;

                hover.close();

                if (within) {
                    onLeave?.();
                }
            }}
            open
        >
            <PopoverPanel autofocus={hover.token?.focus === true} label={label}>
                <div
                    data-part="variable-popover"
                    onBlur={(event) => {
                        // Moving between the controls of the panel is still being inside it.
                        if (event.currentTarget.contains(event.relatedTarget)) {
                            return;
                        }

                        hover.hold(false);

                        // A pointer still over the panel has not left it: its leave will say so.
                        if (!event.currentTarget.matches(':hover')) {
                            hover.schedule();
                        }
                    }}
                    onFocus={() => {
                        hover.hold(true);
                    }}
                    onPointerEnter={hover.cancel}
                    onPointerLeave={hover.schedule}
                    ref={panel}
                >
                    {children}
                </div>
            </PopoverPanel>
        </Popover>
    );
}
