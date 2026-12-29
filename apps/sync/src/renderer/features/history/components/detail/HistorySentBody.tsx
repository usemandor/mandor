import { useMessages } from '@mandor/i18n';
import type { HistoryEntry } from '@mandor/schema';

import { ResponseBody } from '../../../../response/ResponseBody.js';
import { sentNothing, sentResponseOf } from '../../lib/sent-response.js';
import { HistoryNothing } from './HistoryNothing.js';

type HistorySentBodyProps = {
    request: HistoryEntry['request'];
    resource: string;
};

/** The body as it left, read by the views the body of a response is read by. */
export function HistorySentBody({ request, resource }: HistorySentBodyProps) {
    const labels = useMessages('history');
    const { body, headers } = request;

    if (sentNothing(body)) {
        return <HistoryNothing>{labels('noBody')}</HistoryNothing>;
    }

    return <ResponseBody resource={resource} response={sentResponseOf(headers, body)} />;
}
