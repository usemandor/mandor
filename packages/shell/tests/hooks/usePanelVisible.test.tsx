import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { usePanelVisible } from '../../src/hooks/usePanelVisible.js';
import { panelVisibility } from '../support/panel-visibility.js';

describe('usePanelVisible', () => {
    it('follows the panel as it is shown and hidden, and stops listening when it goes', () => {
        const panel = panelVisibility(false);
        const { result, unmount } = renderHook(() => usePanelVisible(panel.api));

        expect(result.current).toBe(false);

        act(() => {
            panel.show(true);
        });

        expect(result.current).toBe(true);
        expect(panel.listeners()).toBe(1);

        unmount();

        expect(panel.listeners()).toBe(0);
    });
});
