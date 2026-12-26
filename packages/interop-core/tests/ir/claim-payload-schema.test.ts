import { describe, expect, it } from 'vitest';

import { claimPayloadSchema } from '../../src/ir/claim-payload-schema.js';
import type { InteropPayloadSchema } from '../../src/ir/interop-document.js';

const ORDER: InteropPayloadSchema = { text: '{"title":"Pedido"}', extras: {} };
const PAYMENT: InteropPayloadSchema = { text: '{"title":"Pago"}', extras: {} };

describe('the name a payload schema is kept under', () => {
    it('is the one of its message, shared by the messages that promise the same', () => {
        const schemas: Record<string, InteropPayloadSchema> = {};

        expect(claimPayloadSchema(schemas, 'evento', ORDER)).toBe('evento');
        expect(claimPayloadSchema(schemas, 'evento', { ...ORDER })).toBe('evento');
        expect(schemas).toEqual({ evento: ORDER });
    });

    it('is numbered when a message called alike promises something else', () => {
        const schemas: Record<string, InteropPayloadSchema> = {};

        claimPayloadSchema(schemas, 'evento', ORDER);

        expect(claimPayloadSchema(schemas, 'evento', PAYMENT)).toBe('evento (2)');
        expect(claimPayloadSchema(schemas, 'evento', PAYMENT)).toBe('evento (2)');
        expect(schemas).toEqual({ evento: ORDER, 'evento (2)': PAYMENT });
    });

    it('holds a message called as something every object has', () => {
        const schemas: Record<string, InteropPayloadSchema> = {};
        const names = ['constructor', '__proto__'].map((name) =>
            claimPayloadSchema(schemas, name, ORDER),
        );

        expect(names.map((name) => schemas[name])).toEqual([ORDER, ORDER]);
        expect(Object.keys(schemas)).toEqual(names);
    });
});
