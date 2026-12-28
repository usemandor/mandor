import { useMessages } from '@mandor/i18n';
import { Tabs } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

type SheetPartsProps = PropsWithChildren<{
    /** The lines of the longest text shown in a box, and the rows of the table: see `sheet.css`. */
    lines: number;
    rows: number;
    value: string;
    onValueChange: (value: string) => void;
    /** Written parts ask for more room than read ones. */
    writing: boolean;
}>;

/**
 * The parts of the item, one at a time in the same room: what the room measures comes from what
 * the item holds, never from the part that is open, so changing part moves nothing below.
 */
export function SheetParts({
    children,
    lines,
    rows,
    value,
    onValueChange,
    writing,
}: SheetPartsProps) {
    const sheet = useMessages('sheet');

    return (
        <section
            aria-label={sheet('sections')}
            data-lines={lines}
            data-part="sheet-parts"
            data-rows={rows}
            data-writing={writing}
        >
            <Tabs name="sheet" onValueChange={onValueChange} value={value}>
                {children}
            </Tabs>
        </section>
    );
}
