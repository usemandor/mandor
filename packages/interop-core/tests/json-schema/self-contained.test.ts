import { describe, expect, it } from 'vitest';

import { followedSchemaText, selfContained } from '../../src/json-schema/self-contained.js';

function cite(name: string): { $ref: string } {
    return { $ref: `#/components/schemas/${name}` };
}

const Node = { type: 'object', properties: { next: cite('Node') } };
const DECLARED = { components: { schemas: { Node } } };

describe('a schema that carries the models it cites', () => {
    it('takes each of them once, as a definition of its own', () => {
        const schema = { properties: { a: cite('Node'), b: cite('Node') } };

        expect(selfContained(schema, DECLARED)).toEqual({
            properties: { a: { $ref: '#/$defs/Node' }, b: { $ref: '#/$defs/Node' } },
            $defs: { Node: { type: 'object', properties: { next: { $ref: '#/$defs/Node' } } } },
        });
    });

    it('leaves a schema that already resolves as it is', () => {
        const schema = { $defs: { A: { type: 'string' } }, items: { $ref: '#/$defs/A' } };

        expect(selfContained(schema, {})).toBe(schema);
    });

    it('has no text for an empty schema', () => {
        expect(followedSchemaText({})).toBeUndefined();
        expect(followedSchemaText(cite('Node'), DECLARED)).toContain('"$defs"');
    });
});
