import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SendTargetButton } from '../../../src/renderer/outbound/components/panel/SendTargetButton.js';

describe('the button of a connection a frame can leave through', () => {
    it('shows the connection by its name and hands it over when it is chosen', () => {
        const onPick = vi.fn();
        const target = {
            environmentId: null,
            id: 'alpha',
            live: true,
            name: 'Gateway',
            transport: 'websocket',
            url: 'ws://host',
        } as const;

        render(<SendTargetButton onPick={onPick} target={target} />);
        fireEvent.click(screen.getByRole('button', { name: 'Gateway' }));

        expect(onPick).toHaveBeenCalledWith(target);
    });
});
