import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ComposerEvent } from '../../../../../src/renderer/events/composer-events-store.js';
import { useEventBreaks } from '../../../../../src/renderer/features/connections/hooks/useEventBreaks.js';

const HELD: ComposerEvent = {
    dirty: false,
    event: '',
    eventName: 'Greet',
    eventResource: 'mandor://demo/events/event/greet',
    payload: '{}',
    payloadType: 'json',
    schema: '{"required": ["id"]}',
};

afterEach(cleanup);

describe('what the payload of the event held breaks', () => {
    it('lists what its schema asks of it', async () => {
        const { result } = renderHook(() => useEventBreaks(HELD, 'json'));

        await waitFor(() => {
            expect(result.current.broken).toHaveLength(1);
        });

        expect(result.current.whole).toBe(true);
    });

    it('says nothing while the composer holds no event', () => {
        const { result } = renderHook(() => useEventBreaks(undefined, 'json'));

        expect(result.current.broken).toEqual([]);
    });

    it('names a model there is none of, and the payload is then not proven to meet it', async () => {
        vi.spyOn(bridge.model, 'schemas').mockResolvedValue(success([]));
        shellStore.setState({ activeWorkspaceId: 'composing' });

        const held = { ...HELD, schema: '{"$ref": "Pedido"}' };
        const { result } = renderHook(() => useEventBreaks(held, 'json'));

        expect(result.current.whole).toBe(false);

        await waitFor(() => {
            expect(result.current.unchecked).toEqual([{ name: 'Pedido', why: 'missing' }]);
        });

        expect(result.current.broken).toEqual([]);
        expect(result.current.whole).toBe(false);
        cleanup();
        vi.restoreAllMocks();
        shellStore.getState().reset();
    });
});
