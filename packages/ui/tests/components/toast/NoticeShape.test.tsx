import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NoticeAction } from '../../../src/components/toast/NoticeAction.js';
import { NoticeClose } from '../../../src/components/toast/NoticeClose.js';
import { NoticeDetail } from '../../../src/components/toast/NoticeDetail.js';
import { NoticeShape } from '../../../src/components/toast/NoticeShape.js';
import { NoticeText } from '../../../src/components/toast/NoticeText.js';
import { NoticeTitle } from '../../../src/components/toast/NoticeTitle.js';
import { TooltipProvider } from '../../../src/index.js';
import { byPart } from '../../../src/testing/by-part.js';

afterEach(cleanup);

function draw({ count = 1, onSelect = vi.fn(), onClose = vi.fn() } = {}) {
    render(
        <TooltipProvider>
            <NoticeShape tone="warning">
                <NoticeText>
                    <NoticeTitle count={count}>Sin conexión</NoticeTitle>
                    <NoticeDetail>El servidor no respondió</NoticeDetail>
                </NoticeText>
                <NoticeAction onClick={onSelect}>Reintentar</NoticeAction>
                <NoticeClose label="Cerrar" onClick={onClose} />
            </NoticeShape>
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
        expect(byPart('notice-shape').firstElementChild).toBe(glyph);
    });

    /** The action and the way out stand beside the text, never under it. */
    it('keeps the action and the way out beside the text, both at half its height', () => {
        const { onClose, onSelect } = draw();
        const form = byPart('notice-shape');
        const action = screen.getByRole('button', { name: 'Reintentar' });
        const close = screen.getByRole('button', { name: 'Cerrar' });

        expect(action.parentElement).toBe(form);
        expect(close.parentElement).toContainElement(action);
        expect(byPart('notice-text')).not.toContainElement(action);
        expect(action).toHaveAttribute('data-variant', 'link');
        expect(action).toHaveClass('h-control-sm');
        expect(close).toHaveClass('size-control-sm');
        expect(action).toHaveClass('self-center');
        expect(close).toHaveClass('self-center');

        fireEvent.click(action);
        fireEvent.click(close);

        expect(onSelect).toHaveBeenCalledOnce();
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('says all of it: cutting is up to whoever floats it', () => {
        draw();

        expect(screen.getByText('Sin conexión').className).not.toMatch(/line-clamp|truncate/u);
        expect(byPart('notice-detail').className).not.toMatch(/line-clamp|truncate/u);
    });

    it('counts after the title, outside its text, and says nothing of one', () => {
        draw({ count: 3 });

        expect(byPart('notice-count')).toHaveTextContent('×3');
        expect(screen.getByText('Sin conexión')).not.toContainElement(byPart('notice-count'));
        cleanup();
        draw();

        expect(byPart('notice-title').textContent).toBe('Sin conexión');
    });
});
