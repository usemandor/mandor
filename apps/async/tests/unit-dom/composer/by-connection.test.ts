import { describe, expect, it } from 'vitest';

import { withComposer, withComposerSaved } from '../../../src/renderer/composer/by-connection.js';

describe('the composers a store holds, one per connection', () => {
    it('puts one in place without touching the others', () => {
        const held = { alpha: { dirty: true, text: 'a' } };

        expect(withComposer(held, 'beta', { dirty: false, text: 'b' })).toEqual({
            alpha: { dirty: true, text: 'a' },
            beta: { dirty: false, text: 'b' },
        });
        expect(held).toEqual({ alpha: { dirty: true, text: 'a' } });
    });

    it('takes one away with undefined', () => {
        const held = { alpha: { dirty: true, text: 'a' } };

        expect(withComposer(held, 'alpha', undefined)).toEqual({ alpha: undefined });
    });

    it('marks what was written saved and leaves the others as they were', () => {
        const held = { alpha: { dirty: true, text: 'a' }, beta: { dirty: true, text: 'b' } };

        expect(withComposerSaved(held, 'alpha', held.alpha)).toEqual({
            alpha: { dirty: false, text: 'a' },
            beta: { dirty: true, text: 'b' },
        });
    });

    it('answers the same map when the connection holds something else by then, or nothing', () => {
        const written = { dirty: true, text: 'a' };
        const held = { alpha: { dirty: true, text: 'ab' } };

        expect(withComposerSaved(held, 'alpha', written)).toBe(held);
        expect(withComposerSaved(held, 'beta', written)).toBe(held);
    });
});
