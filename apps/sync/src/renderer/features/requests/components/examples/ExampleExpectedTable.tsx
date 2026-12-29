import { KeyValueTable, type KeyValueColumns } from '@mandor/env';
import { useTabResource, type ArrivalPart } from '@mandor/shell';

import { useExpectedColumns } from '../../hooks/useExpectedColumns.js';
import { useExpectedLines } from '../../hooks/useExpectedLines.js';
import type { ExpectedRow } from '../../lib/expected-lines.js';

/** A row with nothing to say of itself is a name and a value. */
const PLAIN_COLUMNS: KeyValueColumns = { description: false, value: true };

type ExampleExpectedTableProps = {
    /** Whether a row may say what it is and the shape of its value, as a header does. */
    noted?: boolean;
    onWrite: (rows: readonly ExpectedRow[]) => void;
    /** What part of the tab the table is, for the one somebody can be taken to a row of. */
    part?: ArrivalPart;
    rows: readonly ExpectedRow[];
    /** Whose table it is, where one tab shows the tables of several answers. */
    scope?: string;
    /** What the table is a table of. */
    title: string;
};

/**
 * What an example declares of its answer, written by hand as any list of pairs: a line added is a
 * promise the comparison will check, a line deleted one it stops checking. Nothing here goes out,
 * so no line carries the switch that sends it, and its values are literal: no variable resolves
 * against an answer.
 */
export function ExampleExpectedTable({
    noted = false,
    onWrite,
    part,
    rows,
    scope = '',
    title,
}: ExampleExpectedTableProps) {
    const table = `${scope}:${title}`;
    const { lines, onLinesChange } = useExpectedLines(rows, onWrite, table);
    const shown = useExpectedColumns(lines, table);
    const resource = useTabResource();

    return (
        <div
            className="grid h-full min-h-0 min-w-0 content-start gap-gap-group p-pad-panel"
            data-part="example-expected"
        >
            <KeyValueTable
                arrival={part === undefined ? undefined : { resource, part }}
                bulkEdit={false}
                checkable={false}
                columnMenu={noted}
                columns={noted ? shown.columns : PLAIN_COLUMNS}
                environment={undefined}
                lines={lines}
                onColumnsChange={shown.onColumnsChange}
                onLinesChange={(next) => {
                    shown.hold();
                    onLinesChange(next);
                }}
                onVariablesChange={() => undefined}
                title={title}
                typed={false}
                variables={false}
            />
        </div>
    );
}
