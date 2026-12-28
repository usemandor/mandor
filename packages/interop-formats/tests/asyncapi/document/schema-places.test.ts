import { describe, expect, it } from 'vitest';

import { withSchemaPlaces } from '../../../src/asyncapi/document/schema-places.js';

function marked(schema: Record<string, unknown>): Record<string, unknown> {
    return { ...schema, seen: true };
}

describe('the schemas a message carries beside its payload', () => {
    it('writes the headers and the Kafka key, each alone or with its format', () => {
        const extras = {
            title: 'Kept',
            headers: { schemaFormat: 'application/schema+json', schema: { type: 'object' } },
            bindings: { kafka: { key: { type: 'string' }, clientId: 'kept' } },
        };

        expect(withSchemaPlaces(extras, marked)).toEqual({
            title: 'Kept',
            headers: {
                schemaFormat: 'application/schema+json',
                schema: { type: 'object', seen: true },
            },
            bindings: { kafka: { key: { type: 'string', seen: true }, clientId: 'kept' } },
        });
    });

    it('leaves as it is what holds no schema', () => {
        const extras = { headers: true, bindings: { ws: { method: 'GET' } } };

        expect(withSchemaPlaces(extras, marked)).toEqual(extras);
        expect(withSchemaPlaces({}, marked)).toEqual({});
    });
});
