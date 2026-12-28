import { createEnvironment } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { listedAs } from '../src/components/dialog/listed-as.js';

const STORED = createEnvironment({ id: 'prod', name: 'Prod' });

describe('how a row of the column reads', () => {
    it('follows the name being typed', () => {
        const shown = { ...STORED, name: 'Production' };

        expect(listedAs(STORED, shown)).toBe(shown);
    });

    it('keeps the one it had while the name is emptied, or nothing is typed', () => {
        expect(listedAs(STORED, { ...STORED, name: '  ' })).toBe(STORED);
        expect(listedAs(STORED, undefined)).toBe(STORED);
    });
});
