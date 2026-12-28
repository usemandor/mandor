import { describe, expect, it } from 'vitest';

import { modelNameSchema } from '../../src/named-model/model-name-schema.js';
import { modelNodeSchema } from '../../src/named-model/model-node.js';

describe('the lines of the tree of models', () => {
    it('holds folders with what is in them and models by their name', () => {
        const order = {
            kind: 'model',
            path: 'sales/Order.model.yaml',
            name: 'Order',
            title: 'Order',
        };
        const folder = { kind: 'folder', path: 'sales', title: 'Ventas', children: [order] };

        expect(modelNodeSchema.parse(folder)).toEqual(folder);
        expect(modelNodeSchema.safeParse({ ...order, name: '../x' }).success).toBe(false);
    });

    it('takes a name a `$ref` can call and no other', () => {
        expect(modelNameSchema.safeParse('Pedido.v2').success).toBe(true);
        expect(modelNameSchema.safeParse('a/b').success).toBe(false);
    });
});
