import { useMessages } from '@mandor/i18n';
import type { ReactNode } from 'react';

import { VariableInput } from '../field/VariableInput.js';
import { useKeyValueTable } from './key-value-context.js';
import { KeyValueCell } from './KeyValueCell.js';

type KeyValueContentTypeCellProps = {
    onChange: (contentType: string) => void;
    value: string;
};

/**
 * The type a part of a multipart body is sent as, drawn only while the table shows that column.
 * Empty, it says that the type is worked out when it goes out.
 */
export function KeyValueContentTypeCell({
    onChange,
    value,
}: KeyValueContentTypeCellProps): ReactNode {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (table.columns.contentType !== true) {
        return null;
    }

    return (
        <KeyValueCell column="contentType" text={value}>
            <VariableInput
                className="min-w-0 flex-1"
                environment={table.environment}
                label={messages('keyValueColumnContentType')}
                onChange={onChange}
                onKeyDown={table.walk}
                onVariablesChange={table.onVariablesChange}
                placeholder={messages('keyValueContentTypeAuto')}
                value={value}
                variant="flat"
            />
        </KeyValueCell>
    );
}
