import { useMessages } from '@mandor/i18n';

import { VariableInput } from '../field/VariableInput.js';
import { useKeyValueTable } from './key-value-context.js';
import { KeyValueCell } from './KeyValueCell.js';

type KeyValueDescriptionCellProps = {
    /** Whether the empty cell says what it is for, as the empty row of a multipart body does. */
    asks?: boolean | undefined;
    onChange: (description: string) => void;
    value: string;
};

/**
 * The description of a row, drawn only while the table shows that column. A line and the empty
 * row at the end write into the same cell; they only differ in what a keystroke does.
 */
export function KeyValueDescriptionCell({
    asks = false,
    onChange,
    value,
}: KeyValueDescriptionCellProps) {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (!table.columns.description) {
        return null;
    }

    return (
        <KeyValueCell column="description" text={value}>
            <VariableInput
                className="min-w-0 flex-1"
                environment={table.environment}
                label={messages('keyValueColumnDescription')}
                onKeyDown={table.walk}
                onChange={onChange}
                placeholder={
                    table.stacked || asks ? messages('keyValueColumnDescription') : undefined
                }
                onVariablesChange={table.onVariablesChange}
                value={value}
                variant="flat"
            />
        </KeyValueCell>
    );
}
