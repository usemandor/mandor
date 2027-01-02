import { EditorRail } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PublishOptions } from '../../../src/renderer/editor/PublishOptions.js';
import { AppProviders } from '../support/app-providers.js';

afterEach(cleanup);

describe('how a broker is to deliver a message', () => {
    it('shows the level chosen and changes it from the list', () => {
        const onChange = vi.fn();

        render(
            <EditorRail label="Editor actions">
                <PublishOptions onChange={onChange} publish={{ qos: 1 }} transport="mqtt" />
            </EditorRail>,
            { wrapper: AppProviders },
        );
        fireEvent.keyDown(screen.getByRole('button', { name: 'QoS' }), { key: 'Enter' });
        fireEvent.click(screen.getByRole('menuitemradio', { name: '2 · Exactly once' }));

        expect(onChange).toHaveBeenCalledExactlyOnceWith({ qos: 2 });
    });

    it('lights the retain button while the broker is to keep the message', () => {
        render(
            <EditorRail label="Editor actions">
                <PublishOptions onChange={vi.fn()} publish={{ retain: true }} transport="mqtt" />
            </EditorRail>,
            { wrapper: AppProviders },
        );

        expect(screen.getByRole('button', { name: /^Retain/u })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
    });

    it('asks a STOMP broker for a receipt until it is told not to', () => {
        const onChange = vi.fn();

        render(
            <EditorRail label="Editor actions">
                <PublishOptions onChange={onChange} publish={undefined} transport="stomp" />
            </EditorRail>,
            { wrapper: AppProviders },
        );

        const button = screen.getByRole('button', { name: /^Ask for receipt/u });

        expect(button).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(button);
        expect(onChange).toHaveBeenCalledExactlyOnceWith({ receipt: false });
    });

    it('draws nothing for a transport with no broker', () => {
        render(
            <EditorRail label="Editor actions">
                <PublishOptions onChange={vi.fn()} publish={undefined} transport="sse" />
            </EditorRail>,
            { wrapper: AppProviders },
        );

        expect(screen.queryByRole('button')).toBeNull();
    });
});
