import { describe, expect, it } from 'vitest';

import { LANGUAGE_CODES, RESOURCES } from '../src/generated/resources.js';
import { GIVEN_EXAMPLE_NAMES } from '../src/given-names.js';

describe('the names the app gives an example', () => {
    it('are those of every language it speaks', () => {
        expect(GIVEN_EXAMPLE_NAMES).toEqual(
            LANGUAGE_CODES.map((code) => RESOURCES[code].requests.newExample),
        );
    });
});
