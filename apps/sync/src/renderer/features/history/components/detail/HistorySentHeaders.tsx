import { useMessages } from '@mandor/i18n';
import type { HistoryEntry } from '@mandor/schema';

import { ResponseHeaders } from '../../../../response/ResponseHeaders.js';
import { HistoryNothing } from './HistoryNothing.js';

type HistorySentHeadersProps = {
    headers: HistoryEntry['request']['headers'];
};

export function HistorySentHeaders({ headers }: HistorySentHeadersProps) {
    const labels = useMessages('history');

    if (headers.length === 0) {
        return <HistoryNothing>{labels('noHeaders')}</HistoryNothing>;
    }

    return <ResponseHeaders headers={headers} />;
}
