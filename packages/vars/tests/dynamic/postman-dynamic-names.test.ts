import { describe, expect, it } from 'vitest';

import { DYNAMIC_NAMES } from '../../src/dynamic/dynamic-names.js';
import { POSTMAN_DYNAMIC_NAMES } from '../../src/dynamic/postman-dynamic-names.js';

describe('the dynamic variables of Postman', () => {
    it('are each written as one of the built-in ones, and every built-in one has its own', () => {
        expect([...new Set(POSTMAN_DYNAMIC_NAMES.values())].toSorted()).toEqual(
            [...DYNAMIC_NAMES].toSorted(),
        );
        expect(POSTMAN_DYNAMIC_NAMES.get('$guid')).toBe('$uuid');
        expect(POSTMAN_DYNAMIC_NAMES.get('$randomUUID')).toBe('$uuid');
        expect(POSTMAN_DYNAMIC_NAMES.get('$uuid')).toBe('$uuid');
    });
});
