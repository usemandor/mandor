import { Dialog as DialogPrimitive } from 'radix-ui';
import type { PropsWithChildren } from 'react';

import { useFilesDrop } from '../../hooks/useFilesDrop.js';
import { useFocusOpener } from '../../hooks/useFocusOpener.js';
import { hasEditToRestore } from '../../lib/held-text.js';
import { ViewMemoryContext } from '../../lib/view-memory-context.js';
import { IconButton } from '../button/IconButton.js';
import { HeaderActionsContext } from '../collapsible/CollapsibleHeader.js';
import { DIALOG_SCRIM, DIALOG_SURFACE, DIALOG_TITLE } from './dialog-frame.js';
import { DialogHeader } from './DialogHeader.js';

type DialogProps = PropsWithChildren<{
    closeLabel: string;
    /** Takes Escape before the dialog does; true when it used it, and the dialog stays. */
    onEscape?: (() => boolean) | undefined;
    /** Lets files be dropped anywhere on the sheet, which says so under `data-dropping`. */
    onFilesDrop?: ((files: File[]) => void) | undefined;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    title: string;
}>;

/**
 * A modal surface with an exact title and a way out of it. What it holds is written by whoever
 * opens it: a `DialogNav` when it has sections, a `DialogBody` with the form, and a
 * `DialogFooter` with what closes it. Its size follows from those parts, never from the caller.
 *
 * The way out stands in the corner and is written last, so it is the last stop of the tab order:
 * the focus starts on what the dialog holds, which is what whoever opened it came for.
 *
 * Escape on a line that can still give back what it held does that first; the next one closes.
 *
 * No trigger opens it, so it remembers who had the focus and gives it back when it leaves.
 *
 * It asks anew every time it opens: nothing it holds goes into the memory of the tab under it.
 */
export function Dialog({
    children,
    closeLabel,
    onEscape,
    onFilesDrop,
    onOpenChange,
    open,
    title,
}: DialogProps) {
    const opener = useFocusOpener(open);
    const drop = useFilesDrop(onFilesDrop);

    return (
        <DialogPrimitive.Root onOpenChange={onOpenChange} open={open}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className={DIALOG_SCRIM} data-part="dialog-scrim">
                    <DialogPrimitive.Content
                        {...drop.handlers}
                        aria-describedby={undefined}
                        className={DIALOG_SURFACE}
                        data-dropping={drop.dropping ? '' : undefined}
                        data-part="dialog"
                        onCloseAutoFocus={(event) => {
                            const held = document.activeElement;

                            // Whatever the closing left holding the focus keeps it.
                            if (held === null || held === document.body) {
                                event.preventDefault();
                                opener?.deref()?.focus();
                            }
                        }}
                        onEscapeKeyDown={(event) => {
                            if (hasEditToRestore(document.activeElement) || onEscape?.() === true) {
                                event.preventDefault();
                            }
                        }}
                    >
                        <ViewMemoryContext value={null}>
                            <HeaderActionsContext value={false}>
                                <DialogHeader>
                                    <DialogPrimitive.Title className={DIALOG_TITLE}>
                                        {title}
                                    </DialogPrimitive.Title>
                                </DialogHeader>
                                {children}
                                <DialogPrimitive.Close asChild>
                                    <IconButton
                                        data-part="dialog-close"
                                        icon="close"
                                        label={closeLabel}
                                        size="md"
                                    />
                                </DialogPrimitive.Close>
                            </HeaderActionsContext>
                        </ViewMemoryContext>
                    </DialogPrimitive.Content>
                </DialogPrimitive.Overlay>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}
