import { describe, expect, it } from 'vitest';

import { requestBodyOf } from '../../../src/openapi/import/map-request-body.js';
import { responsesOf } from '../../../src/openapi/import/map-responses.js';
import { requestBodyTypeOf } from '../../../src/openapi/import/request-body-of.js';

const TEXT = { type: 'string' };
const SCHEMA = {
    type: 'object',
    properties: {
        id: { ...TEXT, readOnly: true },
        name: TEXT,
        password: { ...TEXT, writeOnly: true },
    },
};

function sent(type: string, media: Record<string, unknown> = { schema: SCHEMA }) {
    return requestBodyOf({ requestBody: { content: { [type]: media } } }, {});
}

function keys(text: string | undefined): string[] {
    return Object.keys(JSON.parse(text ?? '{}') as Record<string, unknown>);
}

describe('a body made from a schema', () => {
    it('sends nothing the server alone writes', () => {
        expect(keys(sent('application/json')?.value)).toEqual(['name', 'password']);
        expect(sent('application/xml')?.value).not.toContain('<id>');
    });

    it('answers nothing the client alone writes', () => {
        const content = { 'application/json': { schema: SCHEMA } };
        const [made] = responsesOf({ responses: { 200: { content } } }, {});

        expect(keys(made?.body)).toEqual(['id', 'name']);
    });

    it('leaves an example written by hand as it is', () => {
        const media = { schema: SCHEMA, example: { id: '1' } };

        expect(keys(sent('application/json', media)?.value)).toEqual(['id']);
    });

    it.each(['application/x-www-form-urlencoded', 'multipart/form-data'])(
        'has no row of %s for what the server alone writes',
        (type) => {
            const { body } = requestBodyTypeOf(sent(type));
            const fields = 'fields' in body ? body.fields.map((field) => field.key) : [];

            expect(fields).toEqual(['name', 'password']);
        },
    );
});
