import { describe, expect, it } from 'vitest';

import { GIVEN_EXAMPLE_NAMES } from '../src/generated/given-names.js';
import { LANGUAGE_CODES } from '../src/generated/resources.js';
import { readLanguage } from '../src/held-messages.js';

describe('the names the app gives an example', () => {
    it('are those of every language it speaks', async () => {
        const said = await Promise.all(LANGUAGE_CODES.map((code) => readLanguage(code)));

        expect(GIVEN_EXAMPLE_NAMES).toEqual(
            said.map((messages) => (messages['requests'] as { newExample: string }).newExample),
        );
    });
});
