import { describe, expect, it } from 'vitest';

import { signatures } from '../../../src/openapi/export/model-signatures.js';

describe('what a schema says, told by a number', () => {
    const idOf = signatures({ Id: { type: 'string' } });

    it('is the same whatever the order of its keys', () => {
        expect(idOf({ type: 'object', title: 'A' })).toBe(idOf({ title: 'A', type: 'object' }));
        expect(idOf({ type: 'object' })).not.toBe(idOf({ type: 'array' }));
        expect(idOf(true)).not.toBe(idOf(false));
    });

    it('reads a reference to a component as what the component says', () => {
        const reference = { $ref: '#/components/schemas/Id' };

        expect(idOf(reference)).toBe(idOf({ type: 'string' }));
        expect(idOf({ items: reference })).toBe(idOf({ items: { type: 'string' } }));
        expect(idOf({ $ref: '#/components/schemas/Gone' })).not.toBe(idOf(reference));
    });

    it('keeps apart what a reference says beside its component', () => {
        const described = { $ref: '#/components/schemas/Id', description: 'x' };

        expect(idOf(described)).not.toBe(idOf({ $ref: '#/components/schemas/Id' }));
    });
});
