import { describe, expect, it } from 'vitest';

import { selfContainedSchemas } from '../../../src/asyncapi/import/self-contained-schemas.js';

const NODE = { $ref: '#/components/schemas/Node' };
const DECLARED = { components: { schemas: { Node: { properties: { next: NODE } } } } };

describe('the schemas of an import', () => {
    it('gives each payload the models it cites and leaves what is no object', () => {
        const read = selfContainedSchemas(
            {
                operations: [],
                payloadSchemas: {
                    Sent: { text: JSON.stringify(NODE), extras: {} },
                    Any: { text: 'true', extras: {} },
                },
            },
            DECLARED,
        );

        expect(JSON.parse(read.payloadSchemas['Sent']?.text ?? '{}')).toEqual({
            $ref: '#/$defs/Node',
            $defs: { Node: { properties: { next: { $ref: '#/$defs/Node' } } } },
        });
        expect(read.payloadSchemas['Any']?.text).toBe('true');
    });
});
