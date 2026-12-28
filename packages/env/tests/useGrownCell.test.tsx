import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useGrownCell } from '../src/components/key-value/useGrownCell.js';

function Rows(): ReactNode {
    const rows = useRef<HTMLDivElement>(null);
    const grown = useGrownCell(rows);

    return (
        <>
            <div onBlur={grown.onBlur} onFocusCapture={grown.onFocusCapture} ref={rows}>
                <div data-kv-cell="value" data-testid="value">
                    <input aria-label="value" />
                </div>
                <div data-kv-cell="description" data-testid="description">
                    <input aria-label="description" />
                </div>
                <button type="button">switch</button>
                {createPortal(<input aria-label="panel" />, document.body)}
            </div>
            <button type="button">outside</button>
        </>
    );
}

function focus(role: 'button' | 'textbox', name: string): void {
    act(() => {
        screen.getByRole(role, { name }).focus();
        vi.runAllTimers();
    });
}

function grown(): string[] {
    return ['value', 'description'].filter((cell) =>
        screen.getByTestId(cell).hasAttribute('data-kv-grown'),
    );
}

describe('the cell open over all its lines', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        render(<Rows />);
    });

    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    it('is the one that holds the focus', () => {
        focus('textbox', 'value');
        expect(grown()).toEqual(['value']);

        focus('textbox', 'description');
        expect(grown()).toEqual(['description']);
    });

    it.each(['switch', 'outside'])('closes when the focus goes to the %s', (name) => {
        focus('textbox', 'value');
        focus('button', name);

        expect(grown()).toEqual([]);
    });

    it('stays while the focus is in a panel it opened', () => {
        focus('textbox', 'value');
        focus('textbox', 'panel');

        expect(grown()).toEqual(['value']);
    });

    it('keeps its lines until the button pressed elsewhere is let go', () => {
        focus('textbox', 'value');

        const outside = screen.getByRole('button', { name: 'outside' });

        fireEvent.pointerDown(outside);
        focus('button', 'outside');
        expect(grown()).toEqual(['value']);

        fireEvent.pointerUp(outside);
        act(() => {
            vi.runAllTimers();
        });
        expect(grown()).toEqual([]);
    });
});
