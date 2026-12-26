import { useMessages } from '@mandor/i18n';
import { StatusText } from '@mandor/ui';

import type { ImportRefusal } from '../../hooks/useImportAdd.js';

type ImportRefusedProps = {
    refused: ImportRefusal | null;
};

/** Why the last documents did not enter the list, said on the sheet they were let go on. */
export function ImportRefused({ refused }: ImportRefusedProps) {
    if (refused === null) {
        return null;
    }

    return (
        <StatusText className="text-xs text-text-error">
            <RefusalWords refused={refused} />
        </StatusText>
    );
}

/** The limit all of it went past, by its size, or what main answered. */
function RefusalWords({ refused }: { refused: ImportRefusal }) {
    const messages = useMessages('import');
    const errors = useMessages('errors');

    if ('over' in refused) {
        return messages('overBatch', { limit: refused.over });
    }

    return errors(refused.code);
}
