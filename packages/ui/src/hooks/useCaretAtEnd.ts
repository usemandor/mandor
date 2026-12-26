import { type FocusEvent, useRef } from 'react';

import { placeCaretAt } from '../lib/caret-offset.js';

/**
 * Where the caret stands when the focus reaches an editable line: after what it holds, ready to
 * go on writing. Left to the browser, a focus that no click on the text gave puts it at the start.
 *
 * Two focuses keep the caret they come with: the one of a click on the text, which picks its
 * spot, and the one of a window that comes back to the line it was left on.
 */
export function useCaretAtEnd() {
    const pressedRef = useRef(false);
    const windowLeftRef = useRef(false);

    return {
        onBlur: (event: FocusEvent<HTMLElement>): void => {
            pressedRef.current = false;
            windowLeftRef.current = document.activeElement === event.currentTarget;
        },
        onFocus: (event: FocusEvent<HTMLElement>): void => {
            if (!pressedRef.current && !windowLeftRef.current) {
                placeCaretAt(event.currentTarget, event.currentTarget.textContent.length);
            }
        },
        onPointerDown: (): void => {
            pressedRef.current = true;
        },
    };
}
