import {
    GRAPHQL_REQUEST_ITEM_KIND,
    type GraphqlBlock,
    graphqlBlockSchema,
    GRPC_REQUEST_ITEM_KIND,
    type HistoryEntry,
    type HistoryGrpc,
    REQUEST_ITEM_KIND,
    type RequestBody,
    type RequestItem,
    type SendableItem,
} from '@mandor/schema';

/** Where a remembered send went, read back: everything of a request but what it says. */
export type Address = Omit<RequestItem, 'method' | 'body'>;

/** The remembered send, its address already read and its body as the editor holds one. */
export type Remembered = {
    request: HistoryEntry['request'];
    address: Address;
    body: RequestBody;
};

/** The operation a body of GraphQL says, when it reads as one. */
function graphqlOf(body: RequestBody): GraphqlBlock | undefined {
    if (body.type !== 'json') {
        return undefined;
    }

    try {
        const sent = JSON.parse(body.content) as Record<string, unknown>;
        const { variables } = sent;

        return graphqlBlockSchema.parse({
            ...sent,
            variables: variables === undefined ? '' : JSON.stringify(variables, null, 4),
        });
    } catch {
        return undefined;
    }
}

/** A send of GraphQL whose body no longer reads as one opens as the HTTP it was. */
function graphqlItem({ address, body, request }: Remembered): SendableItem {
    const operation = graphqlOf(body);

    if (operation === undefined) {
        return httpItem({ address, body, request });
    }

    return { kind: GRAPHQL_REQUEST_ITEM_KIND, ...address, graphql: operation };
}

function httpItem({ address, body, request }: Remembered): SendableItem {
    return { kind: REQUEST_ITEM_KIND, ...address, method: request.method, body };
}

/**
 * The call a remembered gRPC send made: its method, the definition that described it and its
 * message. A definition gone since then is said by the request, as for any other that names it.
 */
export function grpcDraftItem(address: Address, kept: HistoryGrpc, message: string): SendableItem {
    return { kind: GRPC_REQUEST_ITEM_KIND, ...address, grpc: { ...kept, message } };
}

/** The request a send of HTTP or of GraphQL comes back as. */
export function draftItemOf(remembered: Remembered): SendableItem {
    if (remembered.request.graphql === undefined) {
        return httpItem(remembered);
    }

    return graphqlItem(remembered);
}
