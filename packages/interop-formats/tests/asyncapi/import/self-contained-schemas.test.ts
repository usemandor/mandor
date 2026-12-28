import { componentModels } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { selfContainedSchemas } from '../../../src/asyncapi/import/self-contained-schemas.js';

const NODE = { $ref: '#/components/schemas/Node' };
const DECLARED = { components: { schemas: { Node: { properties: { next: NODE } } } } };

describe('the schemas of an import', () => {
    it('call their models by name, and keep what they say whole for samples', () => {
        const read = selfContainedSchemas(
            {
                operations: [],
                payloadSchemas: {
                    Sent: { text: JSON.stringify(NODE), extras: {} },
                    Any: { text: 'true', extras: {} },
                },
            },
            { declared: DECLARED, closed: componentModels(DECLARED).closed },
        );
        const sent = read.payloadSchemas['Sent'];

        expect(JSON.parse(sent?.text ?? '{}')).toEqual({ $ref: 'Node' });
        expect(JSON.parse(sent?.shape ?? '{}')).toEqual({
            $ref: '#/$defs/Node',
            $defs: { Node: { properties: { next: { $ref: '#/$defs/Node' } } } },
        });
        expect(read.payloadSchemas['Any']).toEqual({ text: 'true', extras: {} });
    });
});
