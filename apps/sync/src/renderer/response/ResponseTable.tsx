import { useMessages } from '@mandor/i18n';
import {
    IconButton,
    Table,
    TableHead,
    TableHeaderCell,
    TableTools,
    type TableColumn,
} from '@mandor/ui';

import { ResponseTableRow, type ResponseRowData } from './ResponseTableRow.js';

type ResponseTableProps = {
    /** What the table is a table of: the name a screen reader announces it by. */
    label: string;
    onCopy: (text: string) => void;
    rows: readonly ResponseRowData[];
};

/** What a declared header may say beyond its pair; a column shows once a row says it. */
const SAID = [
    { field: 'description', label: 'columnDescription' },
    { field: 'schema', label: 'columnSchema' },
] as const;

/**
 * Names and values in the order they arrived, repeats included, on the table every list of
 * pairs lays on: read only, the head copies all of them and each line copies itself.
 */
export function ResponseTable({ label, onCopy, rows }: ResponseTableProps) {
    const labels = useMessages('requests');
    const said = SAID.filter(({ field }) => rows.some((row) => (row[field] ?? '') !== ''));
    // Four columns at the least of a pair would not fit beside the request: each narrows further.
    const least = said.length === 0 ? 'md' : 'sm';
    const columns: readonly TableColumn[] = [
        { id: 'name', kind: 'fluid', min: least, weight: 1 },
        { id: 'value', kind: 'fluid', min: least, weight: 2 },
        ...said.map(({ field }) => ({
            id: field,
            kind: 'fluid' as const,
            min: 'sm' as const,
            weight: 1.5,
        })),
    ];

    return (
        <Table columns={columns} label={label}>
            <TableHead>
                <TableHeaderCell column="name">{labels('columnName')}</TableHeaderCell>
                <TableHeaderCell column="value">{labels('columnValue')}</TableHeaderCell>
                {said.map(({ field, label: heading }) => (
                    <TableHeaderCell column={field} key={field}>
                        {labels(heading)}
                    </TableHeaderCell>
                ))}
                <TableTools label={labels('columnActions')}>
                    <IconButton
                        icon="copy"
                        label={labels('copyAll')}
                        onClick={() => {
                            onCopy(rows.map((row) => row.copy).join('\n'));
                        }}
                        size="sm"
                    />
                </TableTools>
            </TableHead>
            <tbody data-part="response-rows">
                {rows.map((row, index) => (
                    <ResponseTableRow
                        key={`${row.name}:${String(index)}`}
                        onCopy={onCopy}
                        row={row}
                        said={said.map(({ field }) => field)}
                    />
                ))}
            </tbody>
        </Table>
    );
}
