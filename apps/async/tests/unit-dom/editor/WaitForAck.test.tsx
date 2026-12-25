import { EditorRail } from '@mandor/ui';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { WaitForAck } from '../../../src/renderer/editor/WaitForAck.js';
import { AppProviders } from '../support/app-providers.js';

describe('the button that waits for the reply of the server', () => {
    it('says whether it waits and asks for the opposite when pressed', () => {
        const onChange = vi.fn<(enabled: boolean) => void>();

        render(
            <EditorRail label="Editor actions">
                <WaitForAck enabled onChange={onChange} transport="socketio" />
            </EditorRail>,
            { wrapper: AppProviders },
        );

        const button = screen.getByRole('button', { name: 'Wait for ack' });

        fireEvent.click(button);

        expect(button).toHaveAttribute('aria-pressed', 'true');
        expect(onChange).toHaveBeenCalledWith(false);
    });

    it('is not there for a transport whose events have no name', () => {
        render(<WaitForAck enabled={false} onChange={vi.fn()} transport="websocket" />, {
            wrapper: AppProviders,
        });

        expect(screen.queryByRole('button')).toBeNull();
    });
});
