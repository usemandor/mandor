import { success } from '@mandor/ipc';
import { createSocketIoMessageItem } from '@mandor/schema';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useMessageRetype } from '../../../../../src/renderer/features/messages/hooks/useMessageRetype.js';
import type { HeldMessage } from '../../../../../src/renderer/features/messages/lib/held-message.js';

const MESSAGE: HeldMessage = {
    ...createSocketIoMessageItem({ name: 'order:update', event: 'order:created' }),
    kind: 'socketio',
};

describe('changing the type of a message', () => {
    it('edits it into the other type and then reads the tree of its workspace', async () => {
        const tree = vi.spyOn(window.mandor.collections, 'tree').mockResolvedValue(success([]));
        const edit = vi.fn<(changes: Partial<HeldMessage>) => void>();
        const { result } = renderHook(() =>
            useMessageRetype('mandor://local/events/item/order-update', MESSAGE, edit),
        );

        act(() => {
            result.current('message');
        });

        expect(edit).toHaveBeenCalledWith(
            expect.objectContaining({ channel: 'order:created', kind: 'message' }),
        );
        await waitFor(() => {
            expect(tree).toHaveBeenCalledWith({ workspaceId: 'events' });
        });
        tree.mockRestore();
    });
});
