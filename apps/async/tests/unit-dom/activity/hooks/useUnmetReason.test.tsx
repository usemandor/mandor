import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useUnmetReason } from '../../../../src/renderer/activity/hooks/useUnmetReason.js';
import { registerInboundSchemas } from '../../../../src/renderer/activity/inbound-schema.js';
import { messageEntryOf } from '../../support/activity-entries.js';

const SCHEMA = '{"type": "object", "properties": {"id": {"type": "number"}}}';

function Wrapper({ children }: PropsWithChildren) {
    return <MessagesProvider preferences={{ language: 'es' }}>{children}</MessagesProvider>;
}

describe('why a frame did not meet its schema', () => {
    it('says the first reason of a frame that arrived, and where', async () => {
        const off = registerInboundSchemas({
            schemaForChannel: vi.fn().mockResolvedValue(SCHEMA),
        });
        const entry = messageEntryOf({ data: '{"event": "pedidos", "id": "uno"}' }, 'reason-in');
        const { result } = renderHook(() => useUnmetReason(entry), { wrapper: Wrapper });

        await waitFor(() => {
            expect(result.current).toMatch(/^No cumple su schema · id: \S/u);
        });

        off();
    });

    it('says only that it did not, for a frame that left with the seal', () => {
        const entry = messageEntryOf({ direction: 'out', schemaUnmet: true }, 'reason-out');
        const { result } = renderHook(() => useUnmetReason(entry), { wrapper: Wrapper });

        expect(result.current).toBe('No cumple su schema');
    });

    it('says a frame left unchecked, which is not to say it met its schema', () => {
        const entry = messageEntryOf({ direction: 'out', schemaUnchecked: true }, 'reason-blind');
        const { result } = renderHook(() => useUnmetReason(entry), { wrapper: Wrapper });

        expect(result.current).toBe('Sin revisar contra su schema');
    });

    it('says nothing of a frame that owes nothing', () => {
        const entry = messageEntryOf({ direction: 'out' }, 'reason-none');
        const { result } = renderHook(() => useUnmetReason(entry), { wrapper: Wrapper });

        expect(result.current).toBeUndefined();
    });

    it('says a frame calling a model there is none of was not checked, and which', async () => {
        vi.spyOn(bridge.model, 'schemas').mockResolvedValue(success([]));
        shellStore.setState({ activeWorkspaceId: 'reason' });

        const off = registerInboundSchemas({
            schemaForChannel: vi.fn().mockResolvedValue('{"$ref": "Pedido"}'),
        });
        const entry = messageEntryOf({ data: '{"event": "pedidos", "id": 1}' }, 'reason-model');
        const { result } = renderHook(() => useUnmetReason(entry), { wrapper: Wrapper });

        await waitFor(() => {
            expect(result.current).toBe(
                'Sin revisar contra su schema · Sin revisar: no hay ningún modelo llamado Pedido',
            );
        });

        off();
        vi.restoreAllMocks();
        shellStore.getState().reset();
    });
});
