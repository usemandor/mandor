import { useMessages } from '@mandor/i18n';
import type { HistoryEntry } from '@mandor/schema';
import { Tabs, TabsList, TabsPanel, TabsStrip, TabsTab, useRemembered } from '@mandor/ui';

import { sentNothing } from '../../lib/sent-response.js';
import { HistorySentBody } from './HistorySentBody.js';
import { HistorySentHeaders } from './HistorySentHeaders.js';
import { HistorySentText } from './HistorySentText.js';
import { HistorySideName } from './HistorySideName.js';

type HistoryGrpcSentProps = {
    request: HistoryEntry['request'];
    resource: string;
};

/** What a gRPC send carried: its message and its metadata. */
export function HistoryGrpcSent({ request, resource }: HistoryGrpcSentProps) {
    const labels = useMessages('history');
    const requests = useMessages('requests');
    const [section, setSection] = useRemembered('history-grpc-section', 'message');

    return (
        <Tabs name="history-grpc" onValueChange={setSection} value={section}>
            <TabsStrip>
                <HistorySideName>{labels('requestSide')}</HistorySideName>
                <TabsList label={labels('requestSections')}>
                    <TabsTab
                        filled={!sentNothing(request.body)}
                        label={requests('message')}
                        value="message"
                    />
                    <TabsTab
                        filled={request.headers.length > 0}
                        label={requests('metadata')}
                        value="metadata"
                    />
                </TabsList>
            </TabsStrip>
            <TabsPanel value="message">
                <HistoryGrpcMessage request={request} resource={resource} />
            </TabsPanel>
            <TabsPanel value="metadata">
                <HistorySentHeaders headers={request.headers} />
            </TabsPanel>
        </Tabs>
    );
}

/** The message is JSON, which no header says of it; one too big to hold is read from its file. */
function HistoryGrpcMessage({ request, resource }: HistoryGrpcSentProps) {
    const requests = useMessages('requests');
    const { body } = request;

    if (body?.kind !== 'inline' || body.encoding !== 'utf8') {
        return <HistorySentBody request={request} resource={resource} />;
    }

    return (
        <HistorySentText
            label={requests('message')}
            language="json"
            modelKey={`history-message-${resource}`}
            text={body.text}
        />
    );
}
