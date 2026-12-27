// Where the caret stands when the focus reaches a line (`useCaretAtEnd.ts`): after what it holds, ready to go on
// writing, unless the pointer picked a spot of the text or the window only came back.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EditableLine } from '../../../src/components/input/EditableLine.js';
import { FieldBox } from '../../../src/components/input/FieldBox.js';
import { caretOffsetIn, placeCaretAt } from '../../../src/lib/caret-offset.js';
import { byPart } from '../../../src/testing/by-part.js';

const VALUE = 'xxx-ssx';

function field(): HTMLElement {
    render(
        <FieldBox disabled={false} invalid={false} variant="flat">
            <EditableLine
                disabled={false}
                invalid={false}
                label="Value"
                onValueChange={vi.fn()}
                value={VALUE}
            />
        </FieldBox>,
    );

    return screen.getByRole('textbox', { name: 'Value' });
}

/** A browser that gives a line the focus leaves the caret at its start. */
function focusFromItsStart(node: HTMLElement): void {
    placeCaretAt(node, 0);
    act(() => {
        node.focus();
    });
}

describe('the caret of a line that takes the focus', () => {
    it('stands after the text when the click lands beside it', () => {
        const line = field();

        placeCaretAt(line, 0);
        fireEvent.click(byPart('input'));

        expect(line).toHaveFocus();
        expect(caretOffsetIn(line)).toBe(VALUE.length);
    });

    it('stands after the text when the keyboard brings the focus', () => {
        const line = field();

        focusFromItsStart(line);

        expect(caretOffsetIn(line)).toBe(VALUE.length);
    });

    it('stays where the pointer put it when the click lands on the text', () => {
        const line = field();

        fireEvent.pointerDown(line);
        focusFromItsStart(line);

        expect(caretOffsetIn(line)).toBe(0);
    });

    it('goes after the text again once a press on a line already in use is over', () => {
        const line = field();

        focusFromItsStart(line);
        fireEvent.pointerDown(line);
        act(() => {
            line.blur();
        });
        focusFromItsStart(line);

        expect(caretOffsetIn(line)).toBe(VALUE.length);
    });

    it('stays where it was when the window is left and comes back', () => {
        const line = field();

        focusFromItsStart(line);
        placeCaretAt(line, 3);
        // The window goes away and the line is still the one in use of its document.
        fireEvent.blur(line);
        fireEvent.focus(line);

        expect(caretOffsetIn(line)).toBe(3);
    });

    it('leaves alone what is selected from the text to the edge of the box', () => {
        const line = field();

        focusFromItsStart(line);
        document.getSelection()?.selectAllChildren(line);
        fireEvent.click(byPart('input'));

        expect(String(document.getSelection())).toBe(VALUE);
    });
});
