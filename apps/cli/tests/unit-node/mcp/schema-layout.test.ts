import { describe, expect, it } from 'vitest';

import { withSchemasLaidOut } from '../../../src/mcp/schema-layout.js';

const LAID_OUT = '{\n  "type": "object"\n}';

describe('the schemas an agent sends', () => {
    it('go in one line per word, whichever field holds them', () => {
        expect(
            withSchemasLaidOut({ bodySchema: '{"type":"object"}', schema: '{"type":"object"}' }),
        ).toEqual({ bodySchema: LAID_OUT, schema: LAID_OUT });
    });

    it('keep the lines they were written with', () => {
        const schema = '{ "type":\n"object" }';

        expect(withSchemasLaidOut({ schema })).toEqual({ schema });
    });

    it('stay as they came when they are no JSON, too deep or taken away', () => {
        const deep = `${'['.repeat(2_000)}${']'.repeat(2_000)}`;

        expect(withSchemasLaidOut({ bodySchema: '{"type":', schema: deep })).toEqual({
            bodySchema: '{"type":',
            schema: deep,
        });
        expect(withSchemasLaidOut({ bodySchema: null })).toEqual({ bodySchema: null });
    });

    it('leave the rest of what was sent alone', () => {
        expect(withSchemasLaidOut({ body: '{"a":1}', name: 'Alta' })).toEqual({
            body: '{"a":1}',
            name: 'Alta',
        });
    });
});
