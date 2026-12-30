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

    /** Two picks in a row: the first one arriving must not take the second one with it. */
    it('ends on the last language asked for while another was still on its way', async () => {
        releaseOtherMessages('en');

        const { rerender, result } = drawnIn('en');

        rerender({ asked: 'fr' });
        rerender({ asked: 'de' });

        await act(async () => {
            await expect.poll(() => heldMessages('de')).toBeDefined();
        });

        expect(result.current).toBe('de');
        expect(heldMessages('fr')).toBeUndefined();
        expect(heldMessages('en')).toBeUndefined();
    });
});
