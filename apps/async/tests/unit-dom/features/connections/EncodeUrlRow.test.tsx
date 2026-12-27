import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider, type SettingsEditing } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EncodeUrlRow } from '../../../../src/renderer/features/connections/components/dialog/EncodeUrlRow.js';
import type { ResolvedHandshake } from '../../../../src/renderer/features/connections/lib/connection-settings.js';

afterEach(() => {
    cleanup();
});

function draw(change: SettingsEditing<ResolvedHandshake>['change']): void {
    const editing: SettingsEditing<ResolvedHandshake> = {
        change,
        inheritanceOf: () => undefined,
        values: { timeoutMs: 20_000, encodeUrl: true },
    };

    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <EncodeUrlRow editing={editing} />
            </TooltipProvider>
        </MessagesProvider>,
    );
}

describe('EncodeUrlRow', () => {
    it('shows the url encoded and hands the switch over to the handshake', () => {
        const change = vi.fn();

        draw(change);

        const encode = screen.getByRole('switch', { name: 'Encode the URL when sending' });

        expect(encode).toBeChecked();

        fireEvent.click(encode);

        expect(change).toHaveBeenCalledWith({ encodeUrl: false });
    });
});
