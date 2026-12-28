import { looseResource } from '../../../../src/renderer/features/requests/lib/loose-resource.js';
import { itemResource } from '@mandor/collections';
import { failure, success } from '@mandor/ipc';
import type { RequestBody, ResourceUri } from '@mandor/schema';
import { cleanup, fireEvent, renderHook, waitFor } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { useBodyFiles } from '../../../../src/renderer/features/requests/hooks/useBodyFiles.js';
import { filePlaceOf } from '../../../../src/renderer/features/requests/lib/file-place-of.js';
import { filesNamedBy } from '../../../../src/renderer/features/requests/lib/files-named.js';
import { AppProviders } from '../../support/app-providers.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

const ITEM = itemResource('local', 'w1', 'api/upload.yaml');
const BODY: RequestBody = {
    fields: [
        { enabled: true, key: 'a', kind: 'file', local: { id: 'f1' }, value: '' },
        { enabled: true, key: 'b', kind: 'file', value: 'files/aa/b.png' },
        { enabled: true, key: 'c', kind: 'file', value: '' },
        { enabled: true, key: 'd', kind: 'text', value: 'hello' },
    ],
    type: 'form',
};

function hook(resource: ResourceUri, body: RequestBody = BODY) {
    return renderHook(() => useBodyFiles(resource, body), { wrapper: AppProviders });
}

describe('the files a body names', () => {
    it('are the ids of the file fields and the paths written in them', () => {
        expect(filesNamedBy(BODY)).toEqual({ ids: ['f1'], paths: ['files/aa/b.png'] });
        expect(filesNamedBy({ file: 'files/a.png', type: 'binary' })).toEqual({
            ids: [],
            paths: ['files/a.png'],
        });
        expect(filesNamedBy({ type: 'none' })).toEqual({ ids: [], paths: [] });
    });

    it('are chosen for the request of the tab, which has no path while unsaved', () => {
        expect(filePlaceOf(ITEM)).toEqual({ itemPath: 'api/upload.yaml', workspaceId: 'w1' });
        expect(filePlaceOf(looseResource('local', 'w1', 'x1'))).toEqual({
            itemPath: null,
            workspaceId: 'w1',
        });
    });
});

function held(absent: string[] = []) {
    return success({ absent, chosen: [{ id: 'f1', name: 'a.png' }] });
}

describe('where the files of a body come from', () => {
    it('says what was chosen on this computer and what is not where it was', async () => {
        const check = vi.spyOn(syncBridge.bodyFiles, 'check').mockResolvedValue(held(['f1']));

        const { result } = hook(ITEM);

        await waitFor(() => {
            expect(result.current.absent.has('f1')).toBe(true);
        });
        expect(result.current.chosen.get('f1')).toBe('a.png');
        expect(check).toHaveBeenCalledWith({
            ids: ['f1'],
            itemPath: 'api/upload.yaml',
            paths: ['files/aa/b.png'],
            workspaceId: 'w1',
        });
    });

    it('looks again when the window is back, where a file may have gone', async () => {
        const check = vi.spyOn(syncBridge.bodyFiles, 'check').mockResolvedValue(held());

        const { result } = hook(ITEM);

        await waitFor(() => {
            expect(result.current.chosen.size).toBe(1);
        });
        check.mockResolvedValue(held(['f1']));
        fireEvent.focus(window);

        await waitFor(() => {
            expect(result.current.absent.has('f1')).toBe(true);
        });
    });

    it('chooses files for a field of the request, and names them', async () => {
        const pick = vi
            .spyOn(syncBridge.bodyFiles, 'pick')
            .mockResolvedValue(success({ files: [{ id: 'f2', name: 'c.png' }] }));

        const { result } = hook(ITEM, { type: 'none' });

        await act(async () => {
            await expect(result.current.pick(true)).resolves.toEqual([{ id: 'f2' }]);
            await result.current.pick(false, 'f2');
        });
        expect(result.current.chosen.get('f2')).toBe('c.png');
        expect(pick.mock.calls).toEqual([
            [{ itemPath: 'api/upload.yaml', multiple: true, workspaceId: 'w1' }],
            [{ id: 'f2', itemPath: 'api/upload.yaml', multiple: false, workspaceId: 'w1' }],
        ]);
    });

    it('forgets the file of a field, and asks again when main could not', async () => {
        vi.spyOn(syncBridge.bodyFiles, 'check').mockResolvedValue(held());

        const forget = vi.spyOn(syncBridge.bodyFiles, 'forget').mockResolvedValue(success({}));

        const { result } = hook(ITEM);

        await waitFor(() => {
            expect(result.current.chosen.size).toBe(1);
        });
        act(() => {
            result.current.forget('f1');
        });
        expect(result.current.chosen.size).toBe(0);
        expect(forget).toHaveBeenCalledWith({
            id: 'f1',
            itemPath: 'api/upload.yaml',
            workspaceId: 'w1',
        });

        forget.mockResolvedValue(failure('unknown', 'no'));
        act(() => {
            result.current.forget('f1');
        });

        await waitFor(() => {
            expect(result.current.chosen.size).toBe(1);
        });
    });

    it('chooses nothing when main says no', async () => {
        vi.spyOn(syncBridge.bodyFiles, 'pick').mockResolvedValue(
            failure('request-file', 'not chosen here'),
        );

        const { result } = hook(ITEM, { type: 'none' });

        await act(async () => {
            await expect(result.current.pick(false)).resolves.toEqual([]);
        });
        expect(result.current.chosen.size).toBe(0);
    });
});
