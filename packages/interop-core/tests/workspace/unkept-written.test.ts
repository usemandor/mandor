import { describe, expect, it } from 'vitest';

import { detailLossesOf, type LostDetails } from '../../src/workspace/unkept-details.js';
import { holdsNameApart, holdsRewrittenBody } from '../../src/workspace/unkept-written.js';

describe('how a request is written that a document of values cannot say', () => {
    const lost: LostDetails = {
        repeatedNameApart: 'repeatedNamesGrouped',
        bodyText: 'bodyTextRewritten',
    };
    const row = (key: string, enabled = true) => ({ key, value: '1', enabled });
    const apart = [row('a'), row('b'), row('a')];

    it.each([
        ['a query', { query: apart }],
        ['the url and a query', { url: 'http://h.test/x?a=1', query: [row('b'), row('a')] }],
        ['a urlencoded body', { body: { type: 'urlencoded', fields: apart } }],
        ['a form body', { body: { type: 'form', fields: apart } }],
    ])('tells a name that comes again after another one, in %s', (_where, held) => {
        expect(detailLossesOf(held, lost)).toEqual(['repeatedNamesGrouped']);
    });

    it.each([
        ['names together', { query: [row('a'), row('a'), row('b')] }],
        ['a row switched off between them', { query: [row('a'), row('b', false), row('a')] }],
        ['fields the body does not send', { body: { type: 'json', fields: apart } }],
    ])('says nothing of %s', (_what, held) => {
        expect(detailLossesOf(held, lost)).toEqual([]);
    });

    it.each(['{"b":[1,2.50]}', '{"n":1e3}', '{"n":-0}', '{"a":1,"a":2}'])(
        'tells the JSON body %s, whose value is written as another text',
        (content) => {
            expect(detailLossesOf({ body: { type: 'json', content } }, lost)).toEqual([
                'bodyTextRewritten',
            ]);
        },
    );

    it('tells the same of the body of a saved answer in JSON, and of no other', () => {
        const answer = (contentType: string) => ({ contentType, body: '{"n":2.50}' });

        expect(detailLossesOf({ examples: [answer('application/json')] }, lost)).toEqual([
            'bodyTextRewritten',
        ]);
        expect(detailLossesOf({ examples: [answer('text/plain')] }, lost)).toEqual([]);
    });

    it.each([
        ['json', '{ "id" : 12345678901234567890, "t": "{{x}}" }'],
        ['json', '{"a":{{x}},"n":2.50}'],
        ['text', '2.50'],
    ])('says nothing of the %s body %s', (type, content) => {
        expect(detailLossesOf({ body: { type, content } }, lost)).toEqual([]);
    });
});

describe('the two tests of how a request is written', () => {
    const request = { url: '', query: [], body: { type: 'none', content: '', fields: [] } };

    it('hold nothing of a request that writes nothing', () => {
        expect(holdsNameApart({ ...request, examples: [] })).toBe(false);
        expect(holdsRewrittenBody({ ...request, examples: [] })).toBe(false);
    });
});
