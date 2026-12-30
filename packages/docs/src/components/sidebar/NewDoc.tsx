import { useMessages } from '@mandor/i18n';
import { fireAndForget, NewFiledButton } from '@mandor/shell';

import { createDoc } from '../../lib/create-doc.js';

/**
 * Makes one doc. An empty `docs/` is exactly when a way to fill it is needed, so the button sits in
 * the header of the section.
 */
export function NewDoc() {
    const messages = useMessages('docs');

    return (
        <NewFiledButton
            icon="add"
            label={messages('newDoc')}
            onMake={(workspaceId) => {
                fireAndForget(createDoc(workspaceId, messages('newDoc')));
            }}
        />
    );
}
