import { describe, expect, it, vi } from 'vitest';

import type * as SchemaStateModule from '../../src/draft-state/schema-state.js';
import { schemaState } from '../../src/draft-state/schema-state.js';

/** The package as a window that just opened finds it, where nothing has asked for the checker. */
async function freshWindow(): Promise<typeof SchemaStateModule> {
    vi.resetModules();

    return await import('../../src/draft-state/schema-state.js');
}

describe('what a schema text offers to a generation (schemaState)', () => {
    it('is blank while nothing is written', () => {
        expect(schemaState(' \n ')).toBe('blank');
    });

    it('is broken while the text is not a schema', () => {
        expect(schemaState('{ "type": ')).toBe('broken');
        expect(schemaState('{ "type": "nothing" }')).toBe('broken');
    });

    it('is ready once the text is a schema, comments and trailing commas included', () => {
        expect(schemaState('{ "type": "object", /* a note */ }')).toBe('ready');
    });

    it('counts as ready while the checker loads, unless the text does not even read', async () => {
        const fresh = await freshWindow();

        expect(fresh.schemaState('{ "type": "nothing" }')).toBe('ready');
        expect(fresh.schemaState('{ "type": ')).toBe('broken');
    });
});
