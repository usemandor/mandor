import { useMessages } from '@mandor/i18n';
import { arrowPixels, arrowStep, usePointerDrag } from '@mandor/ui';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { measuredSections } from '../../sidebar/measured-sections.js';
import { resizedSections, openSidesOf, type SectionBox } from '../../sidebar/resized-sections.js';
import { sectionDraft } from '../../sidebar/section-draft.js';
import {
    keepSectionHeights,
    resetSectionHeights,
    settleSectionDraft,
} from '../../sidebar/section-layout.js';

type SectionLineProps = {
    /** The place of the section right above the line, counted from the top. */
    line: number;
};

/**
 * The line between two sections, dragged to share their height out anew. Like the edge of the
 * sidebar it draws nothing at rest and lies over the boundary, taking no room. A double click,
 * or Enter, gives the two it parts back to their own content.
 */
export function SectionLine({ line }: SectionLineProps) {
    const messages = useMessages('shell');
    /** Where the drag began: every move is measured from there, so none of them adds up. */
    const start = useRef<{ boxes: SectionBox[]; y: number } | null>(null);
    /** The height above the line, for whoever only hears it; read when the line is reached. */
    const [above, setAbove] = useState(0);
    const drag = usePointerDrag((event) => {
        if (start.current !== null) {
            const { boxes, y } = start.current;

            sectionDraft.setState({ heights: resizedSections(boxes, line, event.clientY - y) });
        }
    });

    function onPointerDown(event: PointerEvent<HTMLElement>): void {
        // Or the press selects the titles it passes over, and the browser drags them instead.
        event.preventDefault();
        start.current = { boxes: measuredSections(event.currentTarget), y: event.clientY };
        drag.onPointerDown(event);
    }

    function onLostPointerCapture(): void {
        start.current = null;
        drag.onLostPointerCapture();
        settleSectionDraft();
    }

    function reset(from: HTMLElement): void {
        const sides = openSidesOf(measuredSections(from), line);

        resetSectionHeights([sides.above[0]?.id ?? '', sides.below[0]?.id ?? '']);
    }

    function onKeyDown(event: KeyboardEvent<HTMLElement>): void {
        const direction = arrowStep(event.key, 'column');
        const boxes = measuredSections(event.currentTarget);

        if (event.key === 'Enter') {
            reset(event.currentTarget);
        }

        if (direction !== 0) {
            event.preventDefault();
            keepSectionHeights(resizedSections(boxes, line, arrowPixels(event) * direction));
        }
    }

    return (
        <div
            aria-label={messages('resizeSection')}
            aria-orientation="horizontal"
            aria-valuenow={above}
            className="absolute inset-x-0 z-splitter before:absolute before:inset-x-0 before:top-1/2 before:-translate-y-1/2"
            data-part="section-line"
            {...drag}
            onDoubleClick={(event) => {
                reset(event.currentTarget);
            }}
            onFocus={(event) => {
                const boxes = measuredSections(event.currentTarget);

                setAbove(Math.round(openSidesOf(boxes, line).above[0]?.height ?? 0));
            }}
            onKeyDown={onKeyDown}
            onLostPointerCapture={onLostPointerCapture}
            onPointerDown={onPointerDown}
            role="separator"
            tabIndex={0}
        />
    );
}
