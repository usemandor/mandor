import { KeyValueTable, keyValueLinesOf, requestLinesOf, type KeyValueColumns } from '@mandor/env';
import type { Environment, RequestLine, Variable } from '@mandor/schema';
import { useTabResource, type ArrivalPart } from '@mandor/shell';
import { useRemembered } from '@mandor/ui';

type RequestPairsProps = {
    /** A table of the query: a new name with no value goes out with no `=`. */
    bareWhenNew?: boolean | undefined;
    environment: Environment | undefined;
    /** The keys are given, as the path gives them: only what stands beside each is written. */
    fixedKeys?: boolean | undefined;
    lines: RequestLine[];
    onChange: (lines: RequestLine[]) => void;
    /** The variables the pairs name and nobody declared, handed over to be declared. */
    onVariablesChange: (variables: readonly Variable[]) => void;
    /** What part of the request the table is, for somebody to be taken to one of its rows. */
    part: ArrivalPart;
    /** What the table is a table of. */
    title: string;
};

/** The columns a table of pairs opens with; the reader may take one away for a while. */
const OPENING_COLUMNS: KeyValueColumns = { description: true, value: true };

/**
 * A list of pairs of the request as one table — its query, its path params, the fields of an
 * urlencoded body: key, value and what each pair is for, with the type a pair promises under
 * the popover of its row. Which columns are on screen is reading state,
 * so it never reaches the file; the rows do, through the same patch every edit of the panel
 * travels by.
 */
export function RequestPairs({
    bareWhenNew,
    environment,
    fixedKeys = false,
    lines,
    onChange,
    onVariablesChange,
    part,
    title,
}: RequestPairsProps) {
    const resource = useTabResource();
    const [columns, setColumns] = useRemembered<KeyValueColumns>(
        `shown-columns:${title}`,
        OPENING_COLUMNS,
    );

    return (
        <KeyValueTable
            arrival={{ resource, part }}
            bulkEdit={!fixedKeys}
            columns={columns}
            environment={environment}
            fixedKeys={fixedKeys}
            lines={keyValueLinesOf(lines)}
            onColumnsChange={setColumns}
            onLinesChange={(next) => {
                onChange(requestLinesOf(next, lines, { bareWhenNew }));
            }}
            onVariablesChange={onVariablesChange}
            title={title}
            typed
        />
    );
}
