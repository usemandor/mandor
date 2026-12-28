import { useMessages } from '@mandor/i18n';
import { Input } from '@mandor/ui';

import { useKeyValueTable } from './key-value-context.js';
import { KeyValueCell } from './KeyValueCell.js';

type KeyValueSchemaCellProps = {
    onChange: (schema: string) => void;
    value: string;
};

/**
 * The JSON Schema of the value of a row, as the text it is kept as, drawn only while the table
 * shows that column. It is a shape and not something that goes out, so no variable resolves in it.
 */
export function KeyValueSchemaCell({ onChange, value }: KeyValueSchemaCellProps) {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (table.columns.schema !== true) {
        return null;
    }

    return (
        <KeyValueCell column="schema" text={value}>
            <Input
                className="min-w-0 flex-1 font-mono"
                label={messages('keyValueColumnSchema')}
                onKeyDown={table.walk}
                onValueChange={onChange}
                placeholder={table.stacked ? messages('keyValueColumnSchema') : undefined}
                value={value}
                variant="flat"
            />
        </KeyValueCell>
    );
}
