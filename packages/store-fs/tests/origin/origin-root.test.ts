import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { originRootBeside } from '../../src/origin/origin-root.js';

describe('where the copy of an origin of an app goes', () => {
    it('stands beside the local one, under the folder of the app', () => {
        const local = join('docs', 'Mandor', 'request', 'local');

        expect(originRootBeside(local, 'abc')).toBe(join('docs', 'Mandor', 'request', 'abc'));
    });
});
