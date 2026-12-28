import { describe, expect, it } from 'vitest';

import { createDraw } from '../../src/dynamic/dynamic-draw.js';
import { DYNAMIC_GENERATORS } from '../../src/dynamic/dynamic-generators.js';
import { DYNAMIC_NAMES } from '../../src/dynamic/dynamic-names.js';

describe('the generators of the dynamic variables', () => {
    it('make a value for each name of the list and for no other', () => {
        const draw = createDraw();

        expect(Object.keys(DYNAMIC_GENERATORS).toSorted()).toEqual([...DYNAMIC_NAMES].toSorted());

        for (const name of DYNAMIC_NAMES) {
            expect(DYNAMIC_GENERATORS[name](draw), name).not.toBe('');
        }
    });
});
