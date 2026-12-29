import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useListWalk } from '../../src/hooks/useListWalk.js';

const LINES = ['one', 'two', 'three'];

type WalkedProps = {
    onPick: (index: number) => void;
    onWalk: (index: number) => void;
};

/** A field over a list, walked from the field; a line says it is the one stood on. */
function Walked({ onPick, onWalk }: WalkedProps) {
    const walk = useListWalk('lines', LINES.length, onPick, { from: 1, onWalk });

    return (
        <div>
            <input onKeyDown={walk.onKeyDown} />
            <div role="listbox">
                {LINES.map((line, index) => (
                    <div
                        aria-selected={index === walk.active}
                        id={walk.rowId(index)}
                        key={line}
                        role="option"
                    >
                        {line}
                    </div>
                ))}
            </div>
            <button
                onClick={() => {
                    walk.walkTo(0);
                }}
                type="button"
            >
                first
            </button>
        </div>
    );
}

function stoodOn(): string | null {
    return screen.getByRole('option', { selected: true }).textContent;
}

describe('a list walked from a field', () => {
    it('starts where it is told, moves round with the arrows and tells where it went', () => {
        const onWalk = vi.fn();
        const onPick = vi.fn();

        render(<Walked onPick={onPick} onWalk={onWalk} />);

        const field = screen.getByRole('textbox');

        expect(stoodOn()).toBe('two');

        fireEvent.keyDown(field, { key: 'ArrowDown' });
        fireEvent.keyDown(field, { key: 'ArrowDown' });
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(stoodOn()).toBe('one');
        expect(onWalk.mock.calls).toEqual([[2], [0]]);
        expect(onPick).toHaveBeenCalledWith(0);
    });

    it('walks where it is sent', () => {
        const onWalk = vi.fn();

        render(<Walked onPick={vi.fn()} onWalk={onWalk} />);
        act(() => {
            screen.getByRole('button').click();
        });

        expect(stoodOn()).toBe('one');
        expect(onWalk).toHaveBeenCalledWith(0);
    });
});
