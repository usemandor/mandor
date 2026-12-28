import { ItemProvider } from '@mandor/collections';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MessageMark } from '../../../../../../src/renderer/features/messages/components/mark/MessageMark.js';
import { AppProviders } from '../../../../support/app-providers.js';

function markOf(direction: 'incoming' | undefined): void {
    render(
        <ItemProvider value={{ direction, resource: 'orders/created', saved: undefined }}>
            <MessageMark transport="socketio">
                <span>transport glyph</span>
            </MessageMark>
        </ItemProvider>,
        { wrapper: AppProviders },
    );
}

describe('the mark of a saved message', () => {
    it('is the one of its transport for what goes out', () => {
        markOf(undefined);

        expect(screen.getByText('transport glyph')).toBeInTheDocument();
        expect(screen.queryByRole('img')).toBeNull();
    });

    it('gives way to the one of what comes in, which still names the transport', () => {
        markOf('incoming');

        expect(screen.queryByText('transport glyph')).toBeNull();
        expect(
            screen.getByRole('img', { name: 'Sent by the server over Socket.IO' }),
        ).toBeInTheDocument();
    });
});
