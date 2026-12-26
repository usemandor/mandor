import { success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { coverageOf, useOutlineRead } from '../../src/export/hooks/useOutlineRead.js';

import { AppProviders } from '../support/providers.js';

const ASK = { collection: undefined, format: 'mandor', workspaceId: 'personal' };

describe('reading what would leave', () => {
    it('drops the answer of a dialog that started over', async () => {
        const onRead = vi.fn();
        const slow = Promise.withResolvers<Awaited<ReturnType<typeof bridge.export.outline>>>();

        vi.spyOn(bridge.export, 'outline').mockReturnValue(slow.promise);

        const { result } = renderHook(
            () =>
                useOutlineRead({
                    formats: [{ id: 'mandor', label: 'Mandor' }],
                    onClose: vi.fn(),
                    onRead,
                    scope: 'workspace',
                }),
            { wrapper: AppProviders },
        );

        await act(async () => {
            const reading = result.current.read(ASK);

            result.current.reset();
            slow.resolve(success({ name: 'Shop', nodes: [] }));
            await reading;
        });

        expect(onRead).not.toHaveBeenCalled();
        expect(result.current.shown).toBeNull();
    });

    it('names a collection only when one was asked for', () => {
        expect(coverageOf('workspace', ASK)).toEqual({ scope: 'workspace' });
        expect(coverageOf('collection', { ...ASK, collection: 'orders' })).toEqual({
            scope: 'collection',
            collection: 'orders',
        });
    });
});
