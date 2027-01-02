import { useMessages } from '@mandor/i18n';
import { Card, EmptyState } from '@mandor/ui';

import { useConnectionsStore } from '../../hooks/useConnectionsStore.js';

/** What a tab says once its connection left the list; nothing while the list is on its way. */
export function ConnectionGone() {
    const messages = useMessages('connections');
    const read = useConnectionsStore((state) => state.read);

    if (!read) {
        return null;
    }

    return (
        <Card>
            <EmptyState
                description={messages('goneReason')}
                icon="connection"
                title={messages('gone')}
            />
        </Card>
    );
}
