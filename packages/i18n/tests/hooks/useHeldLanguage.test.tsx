import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Language } from '../../src/generated/resources.js';
import { heldMessages, releaseOtherMessages } from '../../src/held-messages.js';
import { useHeldLanguage } from '../../src/hooks/useHeldLanguage.js';

function drawnIn(first: Language) {
    return renderHook(({ asked }: { asked: Language }) => useHeldLanguage(asked), {
        initialProps: { asked: first },
    });
}

describe('the language a window is drawn in', () => {
    it('keeps the one drawn until the one asked for is here, then lets it go', async () => {
        releaseOtherMessages('en');

        const { rerender, result } = drawnIn('en');

        rerender({ asked: 'fr' });
        expect(result.current).toBe('en');

        await act(async () => {
            await expect.poll(() => heldMessages('fr')).toBeDefined();
        });

        expect(result.current).toBe('fr');
        expect(heldMessages('en')).toBeUndefined();
    });

    /** Letting go of the last one asked for would leave the window with nothing to draw. */
    it('lets nothing go while another language is on its way', () => {
        const { rerender, result } = drawnIn('en');

        rerender({ asked: 'fr' });
        rerender({ asked: 'de' });

        expect(result.current).toBe('de');
        expect(heldMessages('de')).toBeDefined();
        expect(heldMessages('fr')).toBeUndefined();
    });
});
