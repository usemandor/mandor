import { describe, expect, it } from 'vitest';

import { sentGraphqlOf } from '../../../../src/renderer/features/history/lib/sent-graphql.js';

function inline(text: string) {
    return { encoding: 'utf8', kind: 'inline', text } as const;
}

describe('the query and variables of a GraphQL send', () => {
    it('are read apart from the body that left', () => {
        const sent = sentGraphqlOf(inline('{"query":"{ me }","variables":{"id":1}}'));

        expect(sent).toEqual({ query: '{ me }', variables: '{\n    "id": 1\n}' });
    });

    it('have no variables when the send carried none', () => {
        expect(sentGraphqlOf(inline('{"query":"{ me }","variables":null}'))?.variables).toBeNull();
        expect(sentGraphqlOf(inline('{"query":"{ me }"}'))?.variables).toBeNull();
    });

    it.each(['not json', '42', 'null', '{"query":1}', '{}'])(
        'are not made up out of %s',
        (text) => {
            expect(sentGraphqlOf(inline(text))).toBeNull();
        },
    );

    it('are not read off a body the window does not hold as text', () => {
        const stored = {
            bytes: 9,
            contentType: 'application/json',
            kind: 'stored',
            ref: 'a'.repeat(64),
        } as const;

        expect(sentGraphqlOf(stored)).toBeNull();
        expect(sentGraphqlOf(null)).toBeNull();
    });
});
