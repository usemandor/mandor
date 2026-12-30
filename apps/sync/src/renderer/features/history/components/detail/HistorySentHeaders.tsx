import { useMessages } from '@mandor/i18n';
import type { HistoryEntry } from '@mandor/schema';
import { EmptyState } from '@mandor/ui';

import { ResponseHeaders } from '../../../../response/ResponseHeaders.js';

type HistorySentHeadersProps = {
    headers: HistoryEntry['request']['headers'];
};

export function HistorySentHeaders({ headers }: HistorySentHeadersProps) {
    const labels = useMessages('history');

    if (headers.length === 0) {
        return (
            <EmptyState
                description={labels('noHeaders')}
                icon="headers"
                title={labels('noHeadersTitle')}
            />
        );
    }

    return <ResponseHeaders headers={headers} />;
}
