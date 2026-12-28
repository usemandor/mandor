import { describe, expect, it } from 'vitest';

import { modelNameSchema } from '../../src/named-model/model-name-schema.js';

describe('the name of a model as a file says it', () => {
    it.each(['Order', 'order-2', 'shop.Order_line'])('takes %s', (name) => {
        expect(modelNameSchema.safeParse(name).success).toBe(true);
    });

    it.each(['', '.hidden', 'a b', 'a/b', 'CON', 'x'.repeat(300)])('refuses "%s"', (name) => {
        expect(modelNameSchema.safeParse(name).success).toBe(false);
    });
});
