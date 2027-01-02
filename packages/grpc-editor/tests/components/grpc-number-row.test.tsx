import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GrpcNumberRow } from '../../src/components/settings/GrpcNumberRow.js';
import { Providers } from '../support/providers.js';

afterEach(() => {
    cleanup();
});

describe('a setting of a call that is a number (GrpcNumberRow)', () => {
    it('says the setting, its unit and what it is for, and hands over what is typed', () => {
        const onNumber = vi.fn();

        render(
            <GrpcNumberRow
                help="0 is never"
                label="Keepalive"
                min={0}
                onNumber={onNumber}
                unit="ms"
                value={0}
            />,
            { wrapper: Providers },
        );

        const field = screen.getByRole('textbox', { name: 'Keepalive' });

        field.textContent = '250';
        fireEvent.input(field);

        expect(screen.getByText('0 is never')).toBeVisible();
        expect(screen.getByText('ms')).toBeVisible();
        expect(onNumber).toHaveBeenLastCalledWith(250);
    });
});
