import { useMessages } from '@mandor/i18n';

import { useKeyValueTable } from './key-value-context.js';
import type { KeyValueLine } from './key-value-line.js';
import { KeyValueKeyInput } from './KeyValueKeyInput.js';

type KeyValueLineKeyProps = {
    line: KeyValueLine;
};

/** The key of a pair: a field, or the name alone where the table is handed its keys. */
export function KeyValueLineKey({ line }: KeyValueLineKeyProps) {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (table.fixedKeys) {
        return (
            <span
                className="flex h-field min-w-0 items-center border border-transparent px-pad-control text-sm"
                data-part="key-value-name"
            >
                <span className="min-w-0" data-fade-overflow="">
                    {line.name}
                </span>
            </span>
        );
    }

    return (
        <KeyValueKeyInput
            invalid={table.keyInvalid(line)}
            label={messages('keyValueColumnKey')}
            onValueChange={(name) => {
                table.editLine(line.id, { name });
            }}
            value={line.name}
        />
    );
}
