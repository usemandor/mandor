// eslint-disable-next-line no-restricted-imports -- plain Node starts a worker after it, Electron's main does not
import { setFlagsFromString } from 'node:v8';

import { describe, expect, it } from 'vitest';

import { REGEX_FLAGS } from '../../src/request/regex-flags.js';

describe('the flags of the linear regex engine', () => {
    it('lets a pattern that backtracks for ever be read by the engine that never does', () => {
        setFlagsFromString(REGEX_FLAGS);

        const nested = new RegExp('^(a+)+$', 'l');

        expect(nested.test(`${'a'.repeat(10_000)}!`)).toBe(false);
    });
});
