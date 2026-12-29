import { success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useExportStart } from '../../src/export/hooks/useExportStart.js';
import type { ShownExport } from '../../src/export/hooks/useOutlineRead.js';

import { AppProviders } from '../support/providers.js';

const SHOWN: ShownExport = {
    ask: { collection: undefined, format: 'mandor', workspaceId: 'personal' },
    ids: new Map([['key', 'collection/0/item/0']]),
    startsOut: [],
    missing: [],
    missingResponses: [],
    top: { children: [], icon: null, id: 'key', label: 'Shop' },
};

function mountStart(onClose: () => void, dialog: () => number, resolve = false) {
    return renderHook(
        () =>
            useExportStart({
                chosen: new Set(['key']),
                dialog,
                format: 'mandor',
                onClose,
                reading: false,
                resolve,
                scope: 'workspace',
                shown: SHOWN,
            }),
        { wrapper: AppProviders },
    );
}

describe('starting an export', () => {
    it('asks for the values of the variables only when the dialog says so', async () => {
        const write = vi.spyOn(bridge.export, 'write').mockResolvedValue(success({ path: null }));

        for (const resolve of [false, true]) {
            const { result, unmount } = mountStart(vi.fn(), () => 0, resolve);

            await act(() => {
                result.current.start();

                return Promise.resolve();
            });
            unmount();
        }

        expect(write.mock.calls.map(([request]) => request.variables)).toEqual([
            undefined,
            'resolve',
        ]);
    });

    it('closes nothing when the dialog that asked for it is gone', async () => {
        const onClose = vi.fn();
        let dialog = 0;

        vi.spyOn(bridge.export, 'write').mockImplementation(() => {
            dialog += 1;

            return Promise.resolve(success({ path: '/tmp/shop.yaml' }));
        });

        const { result } = mountStart(onClose, () => dialog);

        await act(() => {
            result.current.start();

            return Promise.resolve();
        });

        expect(onClose).not.toHaveBeenCalled();
    });
});
