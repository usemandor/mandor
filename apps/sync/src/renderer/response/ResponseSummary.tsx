import type { HttpResponse } from '@mandor/schema';
import { useLanguage, useMessages, formatBytes, formatDuration } from '@mandor/i18n';
import { Badge, Tooltip } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { responseBytesOf } from './lib/format-response.js';
import { ResponseFact } from './ResponseFact.js';
import { ResponseNetworkDetail } from './ResponseNetworkDetail.js';
import { ResponseSizeDetail } from './ResponseSizeDetail.js';
import { ResponseStatus } from './ResponseStatus.js';
import { ResponseTimeDetail } from './ResponseTimeDetail.js';

type ResponseSummaryProps = PropsWithChildren<{
    response: HttpResponse;
}>;

function Separator() {
    return (
        <span aria-hidden="true" className="text-text-disabled">
            ·
        </span>
    );
}

/**
 * What an answer says first: its status as a pill, the time it took, what it weighed and the
 * connection it came over. Each figure opens what it adds up to when the pointer rests on it.
 * It stands at the far end of the strip of the sections, on the same row, so the first thing
 * read after a send does not cost a row of its own. What the caller puts inside it sits after
 * the facts: the reader of a stored answer and the reader of the last send each add their own.
 */
export function ResponseSummary({ children, response }: ResponseSummaryProps) {
    const labels = useMessages('requests');
    const language = useLanguage();
    const { graphqlErrors, graphqlUninspected, sizes, timings } = response;

    return (
        <div
            className="ms-auto flex min-w-0 items-center gap-gap-tight overflow-hidden text-sm"
            data-fault={graphqlErrors !== undefined}
            data-part="response-summary"
            data-state="done"
        >
            <SummaryStatus status={response.status} statusText={response.statusText} />
            <ResponseFact
                label={labels('responseTime')}
                part="response-time"
                text={formatDuration(timings.totalMs, language)}
            >
                <ResponseTimeDetail timings={timings} />
            </ResponseFact>
            <Separator />
            <ResponseFact
                label={labels('responseSize')}
                part="response-size"
                text={formatBytes(responseBytesOf(sizes), language)}
            >
                <ResponseSizeDetail sizes={sizes} />
            </ResponseFact>
            <Separator />
            <ResponseFact label={labels('network')} part="response-network">
                <ResponseNetworkDetail response={response} />
            </ResponseFact>
            <GraphqlBadge errors={graphqlErrors} />
            <GraphqlUninspectedBadge uninspected={graphqlUninspected} />
            <SummaryExtras>{children}</SummaryExtras>
        </div>
    );
}

/**
 * The status, once the server has said one: a gRPC stream says its own after the last message,
 * so until then there is none to draw.
 */
function SummaryStatus({ status, statusText }: Pick<HttpResponse, 'status' | 'statusText'>) {
    if (status === 0 && statusText === '') {
        return null;
    }

    return (
        <>
            <ResponseStatus status={status} statusText={statusText} />
            <Separator />
        </>
    );
}

function GraphqlBadge({ errors }: { errors: HttpResponse['graphqlErrors'] }) {
    const labels = useMessages('requests');

    if (errors === undefined) {
        return null;
    }

    return <Badge tone="error">{labels('graphqlErrorsBadge', { count: errors.count })}</Badge>;
}

/**
 * A GraphQL answer too large to be read for its errors says so, in a neutral badge: nobody looked,
 * which is not a failure of the server, so it does not take the colour of one.
 */
function GraphqlUninspectedBadge({
    uninspected,
}: {
    uninspected: HttpResponse['graphqlUninspected'];
}) {
    const labels = useMessages('requests');

    if (uninspected !== true) {
        return null;
    }

    return (
        <Tooltip content={labels('graphqlUninspectedHelp')}>
            <span data-part="graphql-uninspected">
                <Badge tone="neutral">{labels('graphqlUninspected')}</Badge>
            </span>
        </Tooltip>
    );
}

function SummaryExtras({ children }: PropsWithChildren) {
    if (children === undefined) {
        return null;
    }

    return <div className="flex shrink-0 items-center gap-gap-tight">{children}</div>;
}
