import { describe, expect, it } from 'vitest';

import { bodyAccept, GRAPHQL_RESPONSE_ACCEPT } from '../../src/request/body-accept.js';

describe('bodyAccept', () => {
    /** The GraphQL over HTTP draft: its own media type first, plain JSON for older servers. */
    it('says a GraphQL body takes back the GraphQL response type, then JSON', () => {
        expect(GRAPHQL_RESPONSE_ACCEPT).toBe(
            'application/graphql-response+json, application/json;q=0.9',
        );
        expect(bodyAccept({ type: 'graphql' })).toBe(GRAPHQL_RESPONSE_ACCEPT);
    });

    it.each(['grpc', 'json', 'xml', 'text', 'urlencoded', 'form', 'none', 'binary'] as const)(

        'says a %s body implies none: the default of the send stands',
        (type) => {
            expect(bodyAccept({ type })).toBeNull();
        },
    );
});
