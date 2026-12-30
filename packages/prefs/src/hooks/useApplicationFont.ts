import { quotedFamily } from '@mandor/ui';
import { useLayoutEffect } from 'react';

/**
 * Puts the font picked for the window ahead of the ones the sheets write with, and takes it off
 * for the font of the product. The editors keep the mono type and their own choice.
 */
export function useApplicationFont(family: string): void {
    useLayoutEffect(() => {
        const root = document.documentElement;
        const chosen = family.trim();

        if (chosen === '') {
            return;
        }

        root.style.setProperty('--mandor-font-chosen', quotedFamily(chosen));

        return () => {
            root.style.removeProperty('--mandor-font-chosen');
        };
    }, [family]);
}
