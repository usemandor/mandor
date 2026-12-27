import { tabOfTest } from '@mandor/ui/testing/view-memory';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { ActivityEntry } from '../../../src/renderer/activity/activity-entry.js';
import { useChosenEntry } from '../../../src/renderer/activity/hooks/useChosenEntry.js';

const RESOURCE = 'mandor://local/events/connection/orders';

const ENTRY: ActivityEntry = {
    at: 1,
    bytes: 2,
    detail: { at: 1, data: '{}', direction: 'in', environmentId: null },
    id: 'frame-1',
    kind: 'connection-message',
};

describe('the entry of a timeline the reader opened', () => {
    it('is still open when its connection comes back in front', () => {
        const tab = tabOfTest();
        const open = () =>
            renderHook(() => useChosenEntry([ENTRY], RESOURCE), { wrapper: tab.Tab });
        const first = open();

        act(() => {
            first.result.current.select('frame-1');
        });
        tab.away(first.unmount);

        expect(open().result.current.selected).toBe(ENTRY);
    });
});
