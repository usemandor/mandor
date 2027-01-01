import { useMessages } from '@mandor/i18n';
import type { HistoryEntry } from '@mandor/schema';
import { Card } from '@mandor/ui';

import { sentKindOf } from '../../lib/send-said.js';
import { HistoryGraphqlSent } from './HistoryGraphqlSent.js';
import { HistoryGrpcSent } from './HistoryGrpcSent.js';
import { HistoryHttpSent } from './HistoryHttpSent.js';

type HistoryRequestCardProps = {
    request: HistoryEntry['request'];
    resource: string;
};

const SENT_OF = { graphql: HistoryGraphqlSent, grpc: HistoryGrpcSent, http: HistoryHttpSent };

/** The request as it left, which is what was saved of it and nothing read from today's. */
export function HistoryRequestCard({ request, resource }: HistoryRequestCardProps) {
    const labels = useMessages('history');
    const Sent = SENT_OF[sentKindOf(request)];

    return (
        <Card aria-label={labels('requestCard')}>
            <Sent request={request} resource={`${resource}/sent`} />
        </Card>
    );
}
