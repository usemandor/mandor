import { z } from 'zod';

import type { HttpResponse } from '../response/http-response.js';
import type { HistoryEntry } from './history-entry.js';
import { historyGraphqlSchema, historyGrpcSchema } from './history-entry-schema.js';

/** What one row of the list needs. A failure keeps its code and never its message. */
export const historySummarySchema = z
    .object({
        id: z.uuid(),
        sentAt: z.iso.datetime(),
        itemPath: z.string().nullable(),
        method: z.string(),
        url: z.string(),
        /** Present for a send of GraphQL: its row wears the glyph and names the operation. */
        graphql: historyGraphqlSchema.optional(),
        /** Present for a send of gRPC: its row names the method it called. */
        grpc: historyGrpcSchema.optional(),
        outcome: z.discriminatedUnion('kind', [
            z
                .object({
                    kind: z.literal('response'),
                    status: z.number().int(),
                    totalMs: z.number().nonnegative(),
                    bodyBytes: z.number().int().nonnegative(),
                    /** A GraphQL answer with `errors` is a failure whatever its status says. */
                    graphqlErrors: z.number().int().nonnegative(),
                })
                .strict(),
            z.object({ kind: z.literal('failure'), code: z.string() }).strict(),
        ]),
    })
    .strict();

export type HistorySummary = z.infer<typeof historySummarySchema>;

/** The code of a send the person stopped. */
const STOPPED = 'request-aborted';

type StoppedOutcome = Extract<HistoryEntry['outcome'], { kind: 'failure' }> & {
    response: HttpResponse;
};

/**
 * Whether the person stopped the send after its answer began: a stream they had seen enough of.
 * What came is the answer, so nothing went wrong.
 */
export function stoppedByPerson(outcome: HistoryEntry['outcome']): outcome is StoppedOutcome {
    return outcome.kind === 'failure' && outcome.code === STOPPED && outcome.response !== undefined;
}

/** The row of the list for an entry, so listing never ships a body across the bridge. */
export function historySummaryOf(entry: HistoryEntry): HistorySummary {
    const { outcome } = entry;
    const row = {
        id: entry.id,
        sentAt: entry.sentAt,
        itemPath: entry.itemPath,
        method: entry.request.method,
        url: entry.request.url,
        ...(entry.request.graphql === undefined ? {} : { graphql: entry.request.graphql }),
        ...(entry.request.grpc === undefined ? {} : { grpc: entry.request.grpc }),
    };

    if (outcome.kind === 'failure' && !stoppedByPerson(outcome)) {
        return { ...row, outcome: { kind: 'failure', code: outcome.code } };
    }

    const { response } = outcome;

    return {
        ...row,
        outcome: {
            kind: 'response',
            status: response.status,
            totalMs: response.timings.totalMs,
            bodyBytes: response.sizes.bodyBytes,
            graphqlErrors: response.graphqlErrors?.count ?? 0,
        },
    };
}
