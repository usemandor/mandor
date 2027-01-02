import { shortNameOf } from '@mandor/grpc-editor';
import { GRAPHQL_MARK, GRPC_MARK, type HistorySummary } from '@mandor/schema';

/** What the entry and its row both say of a send: its verb and what its protocol added. */
type Said = Pick<HistorySummary, 'graphql' | 'grpc' | 'method'>;

/** The protocols a remembered send is read as. */
export type SentKind = 'graphql' | 'grpc' | 'http';

export function sentKindOf({ graphql, grpc }: Omit<Said, 'method'>): SentKind {
    if (graphql !== undefined) {
        return 'graphql';
    }

    if (grpc !== undefined) {
        return 'grpc';
    }

    return 'http';
}

const MARKS: Readonly<Record<SentKind, string | undefined>> = {
    graphql: GRAPHQL_MARK,
    grpc: GRPC_MARK,
    http: undefined,
};

/** The mark of a send: its protocol when it has one of its own, and the verb it went with else. */
export function sendMarkOf(said: Said): string {
    return MARKS[sentKindOf(said)] ?? said.method;
}

/**
 * What a row calls a send: the path it went to, and for gRPC the method without its package,
 * whose address says no path of its own.
 */
export function sendNameOf(path: string, { grpc }: Pick<Said, 'grpc'>): string {
    return grpc === undefined ? path : shortNameOf(grpc.method, grpc.method);
}

/** The address of a send as it left: a gRPC call adds its method to the one of the server. */
export function sendAddressOf(url: string, { grpc }: Pick<Said, 'grpc'>): string {
    return grpc === undefined ? url : `${url.replace(/\/$/u, '')}/${grpc.method}`;
}
