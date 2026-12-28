import { useMessages } from '@mandor/i18n';
import { Input } from '@mandor/ui';
import type { ReactNode } from 'react';

import { SecretField } from '../field/SecretField.js';
import { VariableInput } from '../field/VariableInput.js';
import { useKeyValueTable } from './key-value-context.js';
import { KeyValueFileCell } from './KeyValueFileCell.js';
import type { KeyValueLine } from './key-value-line.js';

type KeyValueValueCellProps = {
    line: KeyValueLine;
};

/**
 * The value cell of a row, in the voice the table was given: the field that speaks
 * variables, the literal line of a table that says nothing about them, or — when the line
 * carries the mark and the table carries secrets — the masked value with its badge and its
 * own eye.
 */
export function KeyValueValueCell({ line }: KeyValueValueCellProps): ReactNode {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (table.files !== undefined && line.kind === 'file') {
        return <KeyValueFileCell files={table.files} line={line} />;
    }

    if (line.secret === true && table.secretable) {
        return (
            <SecretField
                label={messages('keyValueColumnValue')}
                onKeyDown={table.walk}
                onValueChange={(value) => {
                    table.editLine(line.id, { value });
                }}
                value={line.value}
                variant="flat"
            />
        );
    }

    if (table.variables) {
        return (
            <VariableInput
                className="min-w-0 flex-1"
                environment={table.environment}
                label={messages('keyValueColumnValue')}
                onKeyDown={table.walk}
                onChange={(value) => {
                    table.editLine(line.id, { value });
                }}
                onVariablesChange={table.onVariablesChange}
                value={line.value}
                variant="flat"
            />
        );
    }

    return (
        <Input
            className="min-w-0 flex-1"
            label={messages('keyValueColumnValue')}
            onKeyDown={table.walk}
            onValueChange={(value) => {
                table.editLine(line.id, { value });
            }}
            value={line.value}
            variant="flat"
        />
    );
}
