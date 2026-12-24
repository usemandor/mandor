import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Notice } from '../../../src/components/toast/Notice.js';
import { NoticeAction } from '../../../src/components/toast/NoticeAction.js';
import { NoticeClose } from '../../../src/components/toast/NoticeClose.js';
import { NoticeDetail } from '../../../src/components/toast/NoticeDetail.js';
import { NoticeText } from '../../../src/components/toast/NoticeText.js';
import { NoticeTitle } from '../../../src/components/toast/NoticeTitle.js';
import { TooltipProvider } from '../../../src/index.js';
import { byPart } from '../../../src/testing/by-part.js';

afterEach(cleanup);

function draw({ count = 1, onSelect = vi.fn(), onClose = vi.fn() } = {}) {
    render(
        <TooltipProvider>
            <Notice tone="warning">
                <NoticeText>
                    <NoticeTitle count={count}>Sin conexión</NoticeTitle>
                    <NoticeDetail>El servidor no respondió</NoticeDetail>
                </NoticeText>
                <NoticeAction onClick={onSelect}>Reintentar</NoticeAction>
                <NoticeClose label="Cerrar" onClick={onClose} />
            </Notice>
        </TooltipProvider>,
    );

    return { onClose, onSelect };
}

describe('the shape of a notice', () => {
    it('leads with the glyph of its tone, bare, in the colour of the tone', () => {
        draw();

        const glyph = byPart('notice-icon');

        expect(glyph).toHaveClass('text-text-warning');
        expect(glyph.querySelector('svg')).not.toBeNull();
        expect(glyph.className).not.toMatch(/\bbg-|rounded/u);
        expect(byPart('notice-form').firstElementChild).toBe(glyph);
    });

    /** The action and the way out stand beside the text, never under it. */
    it('keeps the action and the way out on the line of the title, at one height', () => {
        const { onClose, onSelect } = draw();
        const form = byPart('notice-form');
        const action = screen.getByRole('button', { name: 'Reintentar' });
        const close = screen.getByRole('button', { name: 'Cerrar' });

        expect(action.parentElement).toBe(form);
        expect(close.parentElement).toContainElement(action);
        expect(byPart('notice-text')).not.toContainElement(action);
        expect(action).toHaveAttribute('data-variant', 'secondary');
        expect(action).toHaveClass('h-control-sm');
        expect(close).toHaveClass('size-control-sm');

        fireEvent.click(action);
        fireEvent.click(close);

        expect(onSelect).toHaveBeenCalledOnce();
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('cuts the title at two lines and the detail at three', () => {
        draw();

        expect(screen.getByText('Sin conexión')).toHaveClass('line-clamp-2', 'text-sm');
        expect(byPart('notice-detail')).toHaveClass('line-clamp-3', 'text-text-secondary');
    });

    it('counts after the title, outside what the title cuts, and says nothing of one', () => {
        draw({ count: 3 });

        expect(byPart('notice-count')).toHaveTextContent('×3');
        expect(screen.getByText('Sin conexión')).not.toContainElement(byPart('notice-count'));
        cleanup();
        draw();

        expect(byPart('notice-title').textContent).toBe('Sin conexión');
    });
});
