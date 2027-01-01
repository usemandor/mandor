import { KeyValueTable, keyValueLinesOf, requestLinesOf, type KeyValueColumns } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import type { Environment, RequestLine, Variable } from '@mandor/schema';
import { useState } from 'react';

type UserPropertiesProps = {
    /** Only a composer has an environment to name variables from; a sheet has none. */
    environment?: Environment | undefined;
    onChange: (lines: RequestLine[]) => void;
    onVariablesChange?: ((variables: readonly Variable[]) => void) | undefined;
    properties: readonly RequestLine[] | undefined;
};

const OPENING_COLUMNS: KeyValueColumns = { description: false, value: true };

/** The pairs of names and values MQTT 5 carries, each one on or off. */
export function UserProperties({
    environment,
    onChange,
    onVariablesChange,
    properties = [],
}: UserPropertiesProps) {
    const messages = useMessages('connections');
    const [columns, setColumns] = useState<KeyValueColumns>(OPENING_COLUMNS);

    return (
        <KeyValueTable
            columns={columns}
            environment={environment}
            lines={keyValueLinesOf(properties)}
            onColumnsChange={setColumns}
            onLinesChange={(lines) => {
                onChange(requestLinesOf(lines, properties));
            }}
            onVariablesChange={(variables) => {
                onVariablesChange?.(variables);
            }}
            title={messages('userProperties')}
            typed={false}
            variables={onVariablesChange !== undefined}
        />
    );
}
