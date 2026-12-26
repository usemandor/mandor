import { success } from '@mandor/ipc';
import { PreferencesProvider } from '@mandor/prefs';
import { MIB_BYTES } from '@mandor/schema';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { NewActivityEntry } from '../../../src/renderer/activity/activity-entry.js';
import { activityKept } from '../../../src/renderer/activity/activity-kept.js';
import { activityStore } from '../../../src/renderer/activity/activity-store.js';
import { useAppliedActivityKept } from '../../../src/renderer/activity/hooks/useAppliedActivityKept.js';
import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

describe('the count of activity the window keeps (useAppliedActivityKept)', () => {
    it('is what the person kept from an earlier run, and the first one again when the window goes', () => {
        window.localStorage.setItem(
            'mandor.preferences',
            JSON.stringify({ 'activity.maxEntries': '2000' }),
        );

        const { unmount } = renderHook(
            () => {
                useAppliedActivityKept();
            },
            { wrapper: PreferencesProvider },
        );

        expect(activityKept.getState().entries).toBe(2000);

        unmount();

        expect(activityKept.getState()).toEqual(activityKept.getInitialState());
    });

    it('tells main the weight the person chose', () => {
        const configure = vi
            .spyOn(asyncBridge.ws, 'configureActivity')
            .mockResolvedValue(success({}));

        window.localStorage.setItem(
            'mandor.preferences',
            JSON.stringify({ 'activity.maxMb': '25' }),
        );
        renderHook(
            () => {
                useAppliedActivityKept();
            },
            { wrapper: PreferencesProvider },
        );

        expect(activityKept.getState().bytes).toBe(25 * MIB_BYTES);
        expect(configure).toHaveBeenCalledWith({ maxMb: 25 });
    });

    /** Lowering the memory has to free it now, without waiting for the next frame. */
    it('trims a timeline that outweighs a lower memory as soon as it is chosen', () => {
        const resource = 'mandor://local/demo/connection/echo';
        const heavy: NewActivityEntry = {
            at: 1,
            bytes: 3 * MIB_BYTES,
            detail: { at: 1, code: 'unknown' },
            kind: 'connection-fault',
        };

        activityKept.setState({ bytes: 10 * MIB_BYTES });
        activityStore.getState().appendActivity(resource, [heavy, { ...heavy, at: 2 }]);
        window.localStorage.setItem(
            'mandor.preferences',
            JSON.stringify({ 'activity.maxMb': '5' }),
        );
        renderHook(
            () => {
                useAppliedActivityKept();
            },
            { wrapper: PreferencesProvider },
        );

        expect(activityStore.getState().entries[resource]).toHaveLength(1);
        expect(activityStore.getState().droppedCount[resource]).toBe(1);
    });
});
