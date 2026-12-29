import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useApplicationFont } from '../../src/hooks/useApplicationFont.js';

function chosen(): string {
    return document.documentElement.style.getPropertyValue('--mandor-font-chosen');
}

describe('the font of the window', () => {
    it('goes ahead of the sheets while one is picked and leaves with the choice', () => {
        const view = renderHook(
            (family: string) => {
                useApplicationFont(family);
            },
            { initialProps: 'Verdana' },
        );

        expect(chosen()).toBe('"Verdana"');

        view.rerender('');

        expect(chosen()).toBe('');

        view.rerender('Comic Sans MS');
        view.unmount();

        expect(chosen()).toBe('');
    });
});
