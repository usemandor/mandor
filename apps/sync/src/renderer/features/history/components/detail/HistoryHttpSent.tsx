import { useMessages } from '@mandor/i18n';
import type { HistoryEntry } from '@mandor/schema';
import { Tabs, TabsList, TabsPanel, TabsStrip, TabsTab, useRemembered } from '@mandor/ui';

import { queryParamsOf } from '../../lib/query-params.js';
import { sentNothing } from '../../lib/sent-response.js';
import { HistorySentBody } from './HistorySentBody.js';
import { HistorySentHeaders } from './HistorySentHeaders.js';
import { HistorySentParams } from './HistorySentParams.js';
import { HistorySideName } from './HistorySideName.js';

type HistoryHttpSentProps = {
    request: HistoryEntry['request'];
    resource: string;
};

/** What an HTTP send carried, in sections; the one open stays open from a send to the next. */
export function HistoryHttpSent({ request, resource }: HistoryHttpSentProps) {
    const labels = useMessages('history');
    const requests = useMessages('requests');
    const [section, setSection] = useRemembered('history-sent-section', 'body');

    return (
        <Tabs name="history-sent" onValueChange={setSection} value={section}>
            <TabsStrip>
                <HistorySideName>{labels('requestSide')}</HistorySideName>
                <TabsList label={labels('requestSections')}>
                    <TabsTab
                        filled={queryParamsOf(request.url).length > 0}
                        label={requests('params')}
                        value="params"
                    />
                    <TabsTab
                        filled={request.headers.length > 0}
                        label={requests('headers')}
                        value="headers"
                    />
                    <TabsTab
                        filled={!sentNothing(request.body)}
                        label={requests('body')}
                        value="body"
                    />
                </TabsList>
            </TabsStrip>
            <TabsPanel value="params">
                <HistorySentParams url={request.url} />
            </TabsPanel>
            <TabsPanel value="headers">
                <HistorySentHeaders headers={request.headers} />
            </TabsPanel>
            <TabsPanel value="body">
                <HistorySentBody request={request} resource={resource} />
            </TabsPanel>
        </Tabs>
    );
}
