import { InfoIcon } from '@mandor/icons';

import { Tooltip } from '../tooltip/Tooltip.js';
import { useRowNote } from './useRowNote.js';

type RowNoteProps = { words: string };

/**
 * The glyph at the end of a line that has something to say, one line per thing. The words show
 * under the pointer on the glyph and when the keyboard lands on the line; a reader of the screen
 * hears them from the description of the line.
 */
export function RowNote({ words }: RowNoteProps) {
    const { glyph, onOpenChange, open } = useRowNote();

    return (
        <Tooltip content={words} onOpenChange={onOpenChange} open={open}>
            <span
                aria-hidden
                className="ms-auto flex size-6 shrink-0 items-center justify-center text-text-secondary hover:text-text-primary"
                data-part="row-note"
                ref={glyph}
            >
                <InfoIcon size="sm" />
            </span>
        </Tooltip>
    );
}
