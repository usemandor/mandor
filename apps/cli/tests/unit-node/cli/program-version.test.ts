import { describe, expect, it } from 'vitest';

import { programVersion } from '../../../src/cli/program-version.js';

describe('the version the program says', () => {
    it('is the one of its release', () => {
        expect(programVersion('1.4.0', '202612261200')).toBe('1.4.0');
    });

    it('is told apart by when it was built in a build of a checkout', () => {
        expect(programVersion('0.0.0', '202612261200')).toBe('0.0.0-dev.202612261200');
    });

    it('is the one declared where nothing was built', () => {
        expect(programVersion('0.0.0', undefined)).toBe('0.0.0');
    });
});
