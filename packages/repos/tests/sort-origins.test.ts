import { createLocalOrigin, createOrigin } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { sortOrigins } from '../src/lib/sort-origins.js';

const LOCAL = createLocalOrigin('Local');

function remote(id: string, name: string) {
    return createOrigin({ id, name, url: `https://github.com/team/${id}.git` });
}

describe('the order of the origins (sortOrigins)', () => {
    it('puts Local first and the others by name, accents and case aside', () => {
        const origins = [remote('z', 'zeta'), remote('o', 'Órdenes'), LOCAL, remote('a', 'alfa')];

        expect(sortOrigins(origins, 'es').map((origin) => origin.name)).toEqual([
            'Local',
            'alfa',
            'Órdenes',
            'zeta',
        ]);
    });
});
