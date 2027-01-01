import { collectionStore } from '@mandor/collections';
import { createStompMessageItem } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { MessageSheet } from '../../../../../../src/renderer/features/messages/components/sheet/MessageSheet.js';
import { messagesStore } from '../../../../../../src/renderer/features/messages/messages-store.js';
import { drawItem } from '../../../../sheet/draw-item.js';

const RESOURCE = 'mandor://local/events/item/pedido-creado';

beforeEach(() => {
    shellStore.getState().reset();
    messagesStore.getState().reset();
    collectionStore.getState().setNodes([]);
});

describe('the settings of a STOMP message with no connection (TransportSettings)', () => {
    it('writes the headers its frame leaves with', async () => {
        messagesStore.getState().setMessage(RESOURCE, {
            ...createStompMessageItem({
                destination: '/queue/orders',
                name: 'Pedido creado',
                payload: '{ "id": 1 }',
                payloadType: 'json',
            }),
            kind: 'stomp',
        });
        drawItem(RESOURCE, <MessageSheet />);
        await editorAt(0);

        fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Settings' }), { button: 0 });

        expect(byPart('stomp-headers')).toBeVisible();
    });
});
