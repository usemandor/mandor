import { useMessages } from '@mandor/i18n';
import { RowLabel, TreeRow } from '@mandor/ui';

import { LineMark } from '../../../sheet/components/list/LineMark.js';

/** The head of the documents that cannot be read, which has nothing to mark. */
export function UnreadableRow() {
    const messages = useMessages('import');

    return (
        <TreeRow>
            <LineMark />
            <RowLabel className="font-semibold">{messages('unreadable')}</RowLabel>
        </TreeRow>
    );
}
