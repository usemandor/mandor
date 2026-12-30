import { useMessages } from '@mandor/i18n';
import { useCopyText } from '@mandor/shell';
import { EmptyState } from '@mandor/ui';

import { ResponseTable } from '../../../../response/ResponseTable.js';
import { queryParamsOf } from '../../lib/query-params.js';

type HistorySentParamsProps = {
    url: string;
};

/** The params the address carried, one to a line. */
export function HistorySentParams({ url }: HistorySentParamsProps) {
    const labels = useMessages('history');
    const requests = useMessages('requests');
    const copy = useCopyText();
    const rows = queryParamsOf(url).map(([name, value]) => ({
        copy: `${name}=${value}`,
        name,
        value,
    }));

    if (rows.length === 0) {
        return (
            <EmptyState
                description={labels('noParams')}
                icon="params"
                title={labels('noParamsTitle')}
            />
        );
    }

    return (
        <div
            className="flex h-full min-h-0 min-w-0 flex-col px-pad-panel py-pad-control"
            data-part="history-sent-params"
        >
            <ResponseTable label={requests('params')} onCopy={copy} rows={rows} />
        </div>
    );
}
