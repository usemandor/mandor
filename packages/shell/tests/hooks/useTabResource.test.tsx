import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useTabResource } from '../../src/hooks/useTabResource.js';
import { TabProvider } from '../../src/tab/tab-context.js';

describe('the resource around a part', () => {
    it('is that of its tab, and nothing outside one', () => {
        const inside = renderHook(useTabResource, {
            wrapper: ({ children }) => (
                <TabProvider value={{ resource: 'item:a', tabId: 't1' }}>{children}</TabProvider>
            ),
        });

        expect(inside.result.current).toBe('item:a');
        expect(renderHook(useTabResource).result.current).toBeUndefined();
    });
});
