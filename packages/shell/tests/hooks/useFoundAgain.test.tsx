import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useFoundAgain } from '../../src/hooks/useFoundAgain.js';
import { shellStore } from '../../src/shell-store.js';
import type { TabKindSpec } from '../../src/tab/tab-kind-registry.js';

const RESOURCE = 'doc:local/personal/guide';

/** A kind whose one thing is there or not as the test says. */
function thing() {
    const listeners = new Set<() => void>();
    let there = true;
    const kind: TabKindSpec = {
        body: null,
        closable: true,
        icon: 'file',
        id: 'doc',
        indicator: null,
        present: () => there,
        status: null,
        subscribeTitles: (onChange) => {
            listeners.add(onChange);

            return () => {
                listeners.delete(onChange);
            };
        },
        title: () => 'Guide',
    };

    return {
        kind,
        set: (next: boolean) => {
            act(() => {
                there = next;
                listeners.forEach((listener) => {
                    listener();
                });
            });
        },
    };
}

function missing(): boolean | undefined {
    return shellStore.getState().resources[RESOURCE]?.missing;
}

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('a tab whose thing comes back', () => {
    it('loses the mark only when the thing appears again', () => {
        const held = thing();

        shellStore.getState().openTab(shellStore.getState().activeGroupId, {
            id: 'tab',
            kind: 'doc',
            resource: RESOURCE,
        });
        renderHook(() => {
            useFoundAgain(held.kind, RESOURCE);
        });
        act(() => {
            shellStore.getState().removeResource(RESOURCE);
        });

        expect(missing()).toBe(true);

        held.set(false);
        held.set(true);

        expect(missing()).toBe(false);
    });
});
