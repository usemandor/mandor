import { describe, expect, it } from 'vitest';

import { hasAddress, modelTitle, titleName } from '../../../src/openapi/export/model-titles.js';

describe('the title of a model', () => {
    it.each([
        ['no title', {}],
        ['an empty one', { title: '  ' }],
        ['one that is no text', { title: 3 }],
    ])('is none for a schema with %s', (_name, schema) => {
        expect(modelTitle(schema, undefined)).toBeUndefined();
    });

    it('is none when it only repeats the name the schema hangs from', () => {
        expect(modelTitle({ title: 'Page Size' }, 'page_size')).toBeUndefined();
        expect(modelTitle({ title: 'Status', enum: [] }, 'status')).toBe('Status');
    });

    it('finds no address in what is not a schema', () => {
        expect(hasAddress('text')).toBe(false);
    });

    it('names a component with the letters, figures and marks it may hold', () => {
        expect(titleName('Línea de pedido / v2.1')).toBe('Linea_de_pedido_v2.1');
    });

    it('finds an address at any depth of a schema, and none in its data', () => {
        expect(hasAddress({ items: { $dynamicAnchor: 'a' } })).toBe(true);
        expect(hasAddress({ default: { $id: 'a' } })).toBe(false);
    });
});
