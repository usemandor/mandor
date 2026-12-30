import { beforeAll, describe, expect, it } from 'vitest';

import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import { schemaToValue } from '../../src/schema-to-value/schema-to-value.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

describe('a sample of a schema with a part nothing can judge', () => {
    /**
     * A recursive reference to itself overflows the checker, which then says nothing of the value.
     */
    it('keeps what was drawn of a schema the checker fails on', () => {
        const loop = JSON.stringify({
            $schema: 'https://json-schema.org/draft/2019-09/schema',
            type: 'object',
            required: ['a'],
            properties: { a: { const: 1 } },
            not: { $recursiveRef: '#' },
        });

        expect(JSON.parse(schemaToValue(loop, { seed: 1 }))).toEqual({ a: 1 });
    });

    it.each(['true', '5', '"text"', '[1]'])(
        'still draws what stands beside a property whose schema is %s',
        (written) => {
            const schema = `{"type": "object", "required": ["a", "b"], "properties": {"a": ${written}, "b": {"type": "string"}}}`;

            const body: unknown = JSON.parse(schemaToValue(schema, { seed: 1 }));

            expect(body).toHaveProperty('b', expect.any(String));
        },
    );
});
