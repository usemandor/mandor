import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PublishProperties } from '../../../src/renderer/editor/PublishProperties.js';
import { AppProviders } from '../support/app-providers.js';

afterEach(cleanup);

function write(name: string, text: string): void {
    const field = screen.getByRole('textbox', { name });

    field.textContent = text;
    fireEvent.input(field);
}

describe('the MQTT 5 properties of a message', () => {
    it('stay folded while the message has none', () => {
        render(<PublishProperties onChange={vi.fn()} properties={undefined} />, {
            wrapper: AppProviders,
        });

        expect(screen.queryByRole('textbox', { name: 'Content type' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'MQTT 5 properties' }));

        expect(screen.getByRole('textbox', { name: 'Content type' })).toBeInTheDocument();
    });

    it('open on what the message holds and drop what is emptied', () => {
        const onChange = vi.fn();

        render(
            <PublishProperties
                onChange={onChange}
                properties={{ contentType: 'text/plain', responseTopic: 'replies' }}
            />,
            { wrapper: AppProviders },
        );
        write('Response topic', '');

        expect(onChange).toHaveBeenCalledExactlyOnceWith({ contentType: 'text/plain' });
    });

    it('leave the message with no properties when the last one goes', () => {
        const onChange = vi.fn();

        render(<PublishProperties onChange={onChange} properties={{ contentType: 'a' }} />, {
            wrapper: AppProviders,
        });
        write('Content type', '');

        expect(onChange).toHaveBeenCalledExactlyOnceWith(undefined);
    });

    it('say that a 3.1.1 connection keeps them and sends none', () => {
        render(<PublishProperties kept onChange={vi.fn()} properties={undefined} />, {
            wrapper: AppProviders,
        });

        expect(screen.getByText(/MQTT 3\.1\.1/u)).toBeInTheDocument();
    });
});
