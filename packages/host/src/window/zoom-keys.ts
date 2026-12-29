import type { WindowZoomStep } from '@mandor/ipc';

import type { ShortcutInput } from '../devtools/watch-devtools-shortcut.js';

/** A key press as `before-input-event` reports it, with the place of the key on the board. */
export type ZoomKeyInput = ShortcutInput & { code: string };

/** By the character typed, so every layout zooms with the keys that carry it, keypad included. */
const STEP_OF_KEY: ReadonlyMap<string, WindowZoomStep> = new Map([
    ['+', 'in'],
    ['=', 'in'],
    ['-', 'out'],
    ['0', 'reset'],
]);

/**
 * The step of the zoom of the window a press asks for, if any: `Ctrl`, or `Cmd` on macOS, with
 * plus, minus or zero. The other of the two modifiers held, or `Alt`, is somebody else's chord:
 * `AltGr` arrives as both and types characters.
 */
export function zoomStepOfKey(
    input: ZoomKeyInput,
    platform: NodeJS.Platform,
): WindowZoomStep | undefined {
    if (input.type !== 'keyDown' || !holdsZoomKey(input, platform)) {
        return undefined;
    }

    // On a French board the digit is typed with shift; the key where zero sits means zero too.
    if (input.code === 'Digit0' && !input.shift) {
        return 'reset';
    }

    return STEP_OF_KEY.get(input.key);
}

function holdsZoomKey(input: ZoomKeyInput, platform: NodeJS.Platform): boolean {
    const apple = platform === 'darwin';
    const held = apple ? input.meta : input.control;
    const other = apple ? input.control : input.meta;

    return held && !other && !input.alt;
}
