import { useMessages } from '@mandor/i18n';
import type { HistoryEntry } from '@mandor/schema';
import { EmptyState } from '@mandor/ui';

import { ResponseBody } from '../../../../response/ResponseBody.js';
import { sentNothing, sentResponseOf } from '../../lib/sent-response.js';

type HistorySentBodyProps = {
    request: HistoryEntry['request'];
    resource: string;
};

/** The body as it left, read by the views the body of a response is read by. */
export function HistorySentBody({ request, resource }: HistorySentBodyProps) {
    const labels = useMessages('history');
    const { body, headers } = request;

    if (sentNothing(body)) {
        return (
            <EmptyState description={labels('noBody')} icon="doc" title={labels('noBodyTitle')} />
        );
    }

    return <ResponseBody resource={resource} response={sentResponseOf(headers, body)} />;
}
