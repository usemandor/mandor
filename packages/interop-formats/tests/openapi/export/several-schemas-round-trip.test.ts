import { describe, expect, it } from 'vitest';

import { recordAt } from '../../../src/openapi/document/node-access.js';
import { errorsOf } from '../support/strictly-valid.js';
import {
    requestItem,
    throughImport,
    workspaceOf,
    writtenDocument,
} from '../support/workspace-round-trip.js';

const PLAIN = { type: 'object', properties: { title: { type: 'string' } } };
const TYPED = { ...PLAIN, required: ['type'] };

function answer(name: string, schema: Record<string, unknown>) {
    return {
        name,
        status: '400',
        contentType: 'application/json',
        body: '{"type":"a","title":"b"}',
        schema: JSON.stringify(schema),
    };
}

function mediaOf(document: Record<string, unknown>): Record<string, unknown> {
    const post = recordAt(recordAt(recordAt(document, 'paths'), '/pets'), 'post');
    const content = recordAt(recordAt(recordAt(post, 'responses'), '400'), 'content');

    return recordAt(content, 'application/json');
}

function written(examples: Record<string, unknown>[]) {
    return writtenDocument(workspaceOf([requestItem('One', { examples })]));
}

describe('a response whose examples answer to different schemas', () => {
    it('says any of them, since one schema may hold another', async () => {
        const document = written([answer('plain', PLAIN), answer('typed', TYPED)]);

        expect(mediaOf(document)['schema']).toEqual({ anyOf: [PLAIN, TYPED] });
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('says one schema they share once, with no list', () => {
        const document = written([answer('one', PLAIN), answer('two', PLAIN)]);

        expect(mediaOf(document)['schema']).toEqual(PLAIN);
    });

    it.each([
        ['any of them', 'anyOf'],
        ['one of them, as a person wrote it', 'oneOf'],
    ])('comes back from an import with each example and %s', async (_name, word) => {
        const schema = { [word]: [PLAIN, TYPED] };
        const document = written([answer('plain', schema), answer('typed', schema)]);
        const { requests, again } = await throughImport(document);

        expect(requests[0]?.fields['examples']).toHaveLength(2);
        expect(mediaOf(again)).toEqual(mediaOf(document));
    });
});
