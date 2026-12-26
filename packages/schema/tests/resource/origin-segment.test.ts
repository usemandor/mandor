import { describe, expect, it } from 'vitest';

import { slugify } from '../../src/id/slugify.js';
import { originSegment } from '../../src/resource/origin-segment.js';

describe('the segment an origin takes in an address', () => {
    /** The sessions already saved hold these: they have to keep opening. */
    it('is the id of its name, as it always was', () => {
        for (const name of ['Local', 'Equipo de Pagos', 'Ñandú 2', 'が']) {
            expect(originSegment(name)).toBe(slugify(name));
        }
    });

    it('takes a plain word for a name with no letter nor digit', () => {
        expect(originSegment('🚀')).toBe('origin');
        expect(originSegment('— ! —')).toBe('origin');
    });
});
