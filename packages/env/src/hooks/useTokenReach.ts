import { caretOffsetIn, placeCaretAt, tokenAt } from '@mandor/ui';
import { useRef, type KeyboardEvent, type RefObject } from 'react';

import type { VariableHover } from './useVariableHover.js';

/** The ways into the popover of a token of a field. */
type TokenReach = {
    onPointerOut: VariableHover['onPointerOut'] | undefined;
    onPointerOver: VariableHover['onPointerOver'] | undefined;
    /** Alt and the down arrow open the token the caret is on; true when the key was taken. */
    openFromKeyboard: (event: KeyboardEvent<HTMLSpanElement>) => boolean;
    /** The panel was left from the keyboard: the line takes the focus back, where it was. */
    takeBack: () => void;
};

/**
 * A field that opens no popover hears neither the pointer nor the keys: it stands inside one, and
 * opening a second would close the first.
 */
export function useTokenReach(
    hover: VariableHover,
    editableRef: RefObject<HTMLSpanElement | null>,
    openable: boolean,
): TokenReach {
    /** Where the caret stood when the keyboard opened a popover, to put it back there. */
    const leftAt = useRef(0);

    function openFromKeyboard(event: KeyboardEvent<HTMLSpanElement>): boolean {
        const node = editableRef.current;

        if (!openable || node === null || !event.altKey || event.key !== 'ArrowDown') {
            return false;
        }

        leftAt.current = caretOffsetIn(node) ?? 0;

        const token = tokenAt(node, leftAt.current);

        if (token === undefined || !hover.openFocused(token)) {
            return false;
        }

        event.preventDefault();

        return true;
    }

    function takeBack(): void {
        const node = editableRef.current;

        if (node !== null) {
            node.focus();
            placeCaretAt(node, leftAt.current);
        }
    }

    return {
        onPointerOut: openable ? hover.onPointerOut : undefined,
        onPointerOver: openable ? hover.onPointerOver : undefined,
        openFromKeyboard,
        takeBack,
    };
}
