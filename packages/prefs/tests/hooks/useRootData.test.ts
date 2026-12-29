import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useRootData } from '../../src/hooks/useRootData.js';

describe('a choice named on the root of the document', () => {
    it('follows the value, names nothing without one and leaves with the window', () => {
        const root = document.documentElement;
        const view = renderHook(
            (value: string) => {
                useRootData('density', value, 'system');
            },
            { initialProps: 'compact' },
        );

        expect(root.dataset['density']).toBe('compact');

        view.rerender('system');

        expect(root).not.toHaveAttribute('data-density');

        view.rerender('comfortable');
        view.unmount();

        expect(root).not.toHaveAttribute('data-density');
    });
});
