import { describe, expect, it } from 'vitest';

import { workspaceJsonSchema } from '../../src/bundle/workspace-json-schema.js';
import { parseCollectionItem } from '../../src/collection/parse-collection-item.js';
import {
    answeredExamples,
    answerOf,
    asExample,
    namedResponses,
    responseRefOf,
    withResponseRefs,
    withSharedResponses,
} from '../../src/named-response/shared-entry.js';

const OWN = { name: 'Made', status: '201', contentType: '', body: '', request: {} };

function request(examples: unknown[]) {
    return parseCollectionItem({
        kind: 'request',
        name: 'Create',
        method: 'POST',
        url: '/',
        examples,
    });
}

const NOT_FOUND = {
    status: '404',
    contentType: 'application/json',
    body: '{}',
    origin: { kind: 'openapi' as const, sourceId: 's' },
};

describe('an entry of the examples of a request', () => {
    it('is read from a bare reference as an example that has its name and no answer', () => {
        const item = request([OWN, { $ref: 'NotFound' }]);

        expect(asExample({ $ref: 'NotFound' })).toEqual({
            name: 'NotFound',
            $ref: 'NotFound',
            status: '',
            contentType: '',
            body: '',
        });
        expect(item.body['examples']).toEqual([
            expect.objectContaining({ name: 'Made' }),
            { $ref: 'NotFound' },
        ]);
        expect(namedResponses(item)).toEqual(['NotFound']);
        expect(responseRefOf(OWN)).toBeUndefined();
    });

    it('calls no shared response when it is no more than a text or nothing', () => {
        const item = request(['NotFound', null, 7]);

        expect(namedResponses(item)).toEqual([]);
        expect(withSharedResponses(item, new Map()).body['examples']).toEqual([
            'NotFound',
            null,
            7,
        ]);
    });

    it('is answered by its shared response, which says it was shared and not where it is from', () => {
        const item = request([{ $ref: 'NotFound' }, { $ref: 'Gone' }, OWN]);
        const filled = withSharedResponses(item, new Map([['NotFound', NOT_FOUND]]));

        expect(filled.body['examples']).toEqual([
            { name: 'NotFound', $ref: 'NotFound', ...answerOf(NOT_FOUND) },
            { name: 'Gone', $ref: 'Gone', status: '', contentType: '', body: '' },
            expect.objectContaining({ name: 'Made' }),
        ]);
    });

    it('goes back to the file as its name and no more', () => {
        const item = request([{ $ref: 'NotFound' }, OWN]);
        const filled = withSharedResponses(item, new Map([['NotFound', NOT_FOUND]]));

        expect(withResponseRefs(filled).body['examples']).toEqual([
            { $ref: 'NotFound' },
            expect.objectContaining({ name: 'Made' }),
        ]);
        expect(withResponseRefs(request([])).body).toEqual(request([]).body);
    });

    it('says nothing to a document of another tool while nobody has its response', () => {
        const own = { name: 'Made', status: '' };
        const gone = { name: 'Gone', $ref: 'Gone', status: '' };
        const shared = { name: 'NotFound', $ref: 'NotFound', status: '404' };

        expect(answeredExamples([own, gone, shared])).toEqual([own, shared]);
    });

    it('is offered in both forms by the published contract', () => {
        const contract = JSON.stringify(workspaceJsonSchema());

        expect(contract).toContain('"required":["$ref"]');
    });
});
