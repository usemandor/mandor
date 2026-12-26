import { success } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import { createLocalOrigin, createOrigin } from '@mandor/schema';
import { bridge, shellStore } from '@mandor/shell';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useOriginList } from '../src/hooks/useOriginList.js';

const fakeBridge = bridge as FakeBridge;
const LOCAL = createLocalOrigin('Local');
const AGENT = createOrigin({ id: 'agent', name: 'Agent', url: 'https://example.invalid/a.git' });

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([LOCAL]);
});

describe('the list of origins of the window', () => {
    it('is read again when another process writes it, and not for anything else', async () => {
        const list = vi.spyOn(fakeBridge.origin, 'list').mockResolvedValue(success([LOCAL, AGENT]));

        renderHook(() => {
            useOriginList();
        });
        await act(() => {
            fakeBridge.emitRepoChanged({ changes: [{ area: 'repo' }] });

            return Promise.resolve();
        });

        expect(list).not.toHaveBeenCalled();

        await act(() => {
            fakeBridge.emitRepoChanged({ changes: [{ area: 'origins' }] });

            return Promise.resolve();
        });

        expect(shellStore.getState().origins).toEqual([LOCAL, AGENT]);
    });
});
