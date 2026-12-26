import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NoticeRow } from '../../../src/components/notice-center/NoticeRow.js';
import type { Notice } from '../../../src/notices.slice.js';

const NOW = 1_700_000_000_000;

function notice(overrides: Partial<Notice> = {}): Notice {
    return {
        at: NOW,
        count: 1,
        id: 'a',
        key: 'a',
        read: false,
        title: 'No se pudo guardar',
        tone: 'error',
        ...overrides,
    };
}

function draw(shown: Notice, onDismiss = vi.fn()) {
    render(
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <ul>
                    <NoticeRow notice={shown} now={NOW} onDismiss={onDismiss} />
                    <li data-testid="next" tabIndex={0} />
                </ul>
            </TooltipProvider>
        </MessagesProvider>,
    );

    return onDismiss;
}

afterEach(() => {
    cleanup();
});

describe('a row of the notice centre', () => {
    it('says what went wrong, how many times and the way out its owner offered', () => {
        const onSelect = vi.fn();

        draw(
            notice({
                action: { label: 'Reintentar', onSelect },
                count: 3,
                detail: 'El disco está lleno',
            }),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

        expect(screen.getByText('No se pudo guardar')).toBeVisible();
        expect(screen.getByText('×3')).toBeVisible();
        expect(screen.getByText('El disco está lleno')).toBeVisible();
        expect(onSelect).toHaveBeenCalledTimes(1);
    });

    /** The same shape as a floating notice, with the age closing the text. */
    it('wears the shape of a notice, the age last in grey and the action beside the title', () => {
        draw(notice({ action: { label: 'Reintentar', onSelect: vi.fn() }, detail: 'Lleno' }));

        const text = byPart('notice-text');

        expect(text.lastElementChild).toBe(byPart('notice-time'));
        expect(byPart('notice-time')).toHaveClass('text-text-secondary');
        expect(text).not.toContainElement(screen.getByRole('button', { name: 'Reintentar' }));
        expect(screen.getByRole('button', { name: 'Reintentar' })).toHaveAttribute(
            'data-variant',
            'secondary',
        );
    });

    /** The floating one cuts them; this is where the rest of the message is read. */
    it('shows a long title and a long detail whole', () => {
        const title = 'No se pudo leer '.repeat(20).trim();
        const detail = 'pedidos.request.yaml '.repeat(20).trim();

        draw(notice({ detail, title }));

        expect(byPart('notice-title')).toHaveTextContent(title);
        expect(byPart('notice-detail')).toHaveTextContent(detail);
        expect(byPart('notice-text').innerHTML).not.toMatch(/line-clamp|truncate/u);
    });

    it('is told apart by its tone', () => {
        draw(notice({ tone: 'warning' }));

        expect(screen.getAllByRole('listitem')[0]).toHaveAttribute('data-tone', 'warning');
    });

    it('is dismissed by its button and by Delete, which moves the focus to the neighbour', () => {
        const onDismiss = draw(notice());
        const row = screen.getAllByRole('listitem')[0] ?? document.body;

        fireEvent.click(screen.getByRole('button', { name: 'Borrar aviso' }));
        fireEvent.keyDown(row, { key: 'Delete' });

        expect(onDismiss).toHaveBeenCalledTimes(2);
        expect(onDismiss).toHaveBeenCalledWith('a');
        expect(screen.getByTestId('next')).toHaveFocus();
    });
});
