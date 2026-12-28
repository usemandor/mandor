import { describe, expect, it } from 'vitest';

import { painted } from '../../src/json-schema/painted-schema.js';
import { shortSchema } from '../../src/json-schema/short-schema.js';

const TEXT = { type: 'string' };

function at(name: string): { $ref: string } {
    return { $ref: `#/$defs/${name}` };
}

const Place = { type: 'object', properties: { street: TEXT, zone: at('Zone') } };
const Zone = { type: 'object', properties: { code: TEXT } };
const Order = { type: 'object', properties: { billing: at('Place'), home: at('Place') } };
const ROOT = { $defs: { Order, Place, Zone } };

describe('a schema cut short for a sample', () => {
    it('is none where the models are few and cite no other again', () => {
        expect(shortSchema(at('Order'), ROOT)).toBeUndefined();
    });

    it('writes each model it reads apart, under a root that keeps what the document wrote', () => {
        const Node = { type: 'object', properties: { next: at('Node') } };
        const cut = shortSchema(at('Node'), { $defs: { Node } });

        expect(cut?.root['$defs']).toMatchObject({ Node });
        expect(cut?.schema).toEqual({ $ref: '#/$defs/x-mandor-painted/0/Node' });
    });

    it('cuts every model written again once the sample would still be long', () => {
        const written = painted(at('Order'), ROOT, true);

        expect(written.root).toHaveProperty(['$defs', 'x-mandor-painted']);
        expect(written.root).toMatchObject({
            $defs: {
                'x-mandor-painted': {
                    '1': { Place: { properties: { street: TEXT, zone: {} } } },
                    '2': { Place: { properties: { street: TEXT } } },
                },
            },
        });
        expect(written.root).not.toHaveProperty([
            '$defs',
            'x-mandor-painted',
            '2',
            'Place',
            'properties',
            'zone',
        ]);
    });
});
