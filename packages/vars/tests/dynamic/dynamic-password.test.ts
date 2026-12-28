import { describe, expect, it } from 'vitest';

import { dynamicPassword } from '../../src/dynamic/dynamic-password.js';

describe('a made-up password', () => {
    it('meets the usual demands every time and needs no escaping', () => {
        for (let attempt = 0; attempt < 500; attempt += 1) {
            expect(dynamicPassword()).toMatch(
                /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!*_.-])[A-Za-z0-9!*_.-]{16}$/u,
            );
        }
    });
});
