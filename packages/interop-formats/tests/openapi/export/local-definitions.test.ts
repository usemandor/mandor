import { describe, expect, it } from 'vitest';

import { definitionsOf } from '../../../src/openapi/export/local-definitions.js';

describe('the definitions of one schema', () => {
    it('are those it writes, at any depth, and one for each name nobody wrote', () => {
        const definitions = definitionsOf({
            $ref: '#/$defs/Missing',
            $defs: { Pet: { $defs: { Tag: { type: 'string' } } } },
        });

        expect([...definitions.keys()]).toEqual([
            '$defs/Pet',
            '$defs/Pet/$defs/Tag',
            '$defs/Missing',
        ]);
        expect(definitions.get('$defs/Missing')?.node).toEqual({});
    });

    it('take in the schema itself when a reference of its own points into it', () => {
        const schema = { title: 'Node', properties: { next: { $ref: '#' } } };

        expect([...definitionsOf(schema).values()]).toEqual([
            { at: [], name: 'Node', node: schema },
        ]);
    });
});
