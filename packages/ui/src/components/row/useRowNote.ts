import { useEffect, useRef, useState, type RefObject } from 'react';

import { focusShowsOn } from '../tooltip/focus-shows-on.js';

/**
 * Opens the note of a line when the keyboard lands on it: the line holds the focus and the note is
 * only a glyph inside it, so nothing would ever focus what carries the words.
 */
export function useRowNote(): {
    glyph: RefObject<HTMLSpanElement | null>;
    onOpenChange: (open: boolean) => void;
    open: boolean;
} {
    const glyph = useRef<HTMLSpanElement>(null);
    const [open, setOpen] = useState(false);

    // The listeners live as long as the glyph does: its line is the same all that time.
    useEffect(() => {
        const row = glyph.current?.closest<HTMLElement>('[role="treeitem"]');
        let frame = 0;

        if (row === undefined || row === null) {
            return;
        }

        const line: HTMLElement = row;

        function show(event: FocusEvent): void {
            if (event.target === line && focusShowsOn(line)) {
                // After the scroll that brings the line into view, which would close the note.
                frame = requestAnimationFrame(() => {
                    setOpen(true);
                });
            }
        }

        function hide(): void {
            cancelAnimationFrame(frame);
            setOpen(false);
        }

        line.addEventListener('focus', show);
        line.addEventListener('blur', hide);

        return () => {
            cancelAnimationFrame(frame);
            line.removeEventListener('focus', show);
            line.removeEventListener('blur', hide);
        };
    }, []);

    return { glyph, onOpenChange: setOpen, open };
}
