import { describe, expect, it } from 'vitest';

import { schemaOfDraft } from '../../src/schema-generation/schema-of-draft.js';

describe('the schema a composer draft generates', () => {
    it('is read off the draft, or nothing when it cannot parse it', () => {
        expect(schemaOfDraft('{"id": 1}')).toContain('"type": "number"');
        expect(schemaOfDraft('{"id": ')).toBeNull();
    });

    it('is read off a draft with comments, and promises nothing of a bare template', () => {
        const draft = '{ // the order\n "id": {{orderId}}, "name": "{{name}}", }';

        expect(JSON.parse(schemaOfDraft(draft) ?? '')).toEqual({
            type: 'object',
            properties: { id: {}, name: { type: 'string' } },
        });
    });

    it('asks for every key when told that all of them are owed', () => {
        expect(JSON.parse(schemaOfDraft('{"id": 1}', { required: true }) ?? '')).toHaveProperty(
            'required',
            ['id'],
        );
    });
});

describe('the schema of a draft nested past what a document is read at', () => {
    it.each([101, 20_000])('is none at %i levels, instead of overflowing', (depth) => {
        expect(schemaOfDraft(`${'['.repeat(depth)}1${']'.repeat(depth)}`)).toBeNull();
    });
});
