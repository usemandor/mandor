import { describe, expect, it } from 'vitest';

import { zoomStepOfKey, type ZoomKeyInput } from '../../src/window/zoom-keys.js';

function press(key: string, held: Partial<ZoomKeyInput> = {}): ZoomKeyInput {
    return {
        type: 'keyDown',
        key,
        code: '',
        control: true,
        meta: false,
        alt: false,
        shift: false,
        ...held,
    };
}

describe('the keys of the zoom of the window', () => {
    it('reads the character typed, so every layout and the keypad zoom', () => {
        expect(zoomStepOfKey(press('='), 'win32')).toBe('in');
        expect(zoomStepOfKey(press('+', { shift: true }), 'win32')).toBe('in');
        expect(zoomStepOfKey(press('+', { code: 'NumpadAdd' }), 'linux')).toBe('in');
        expect(zoomStepOfKey(press('-', { code: 'Digit6' }), 'win32')).toBe('out');
        expect(zoomStepOfKey(press('-', { code: 'NumpadSubtract' }), 'win32')).toBe('out');
        expect(zoomStepOfKey(press('0', { code: 'Numpad0' }), 'win32')).toBe('reset');
    });

    it('takes the key of the zero on a layout that types something else there', () => {
        expect(zoomStepOfKey(press('à', { code: 'Digit0' }), 'win32')).toBe('reset');
        expect(zoomStepOfKey(press('0', { code: 'Digit0', shift: true }), 'win32')).toBe('reset');
    });

    it('asks for Ctrl, or Cmd on macOS, and leaves every other chord alone', () => {
        const command = { control: false, meta: true };

        expect(zoomStepOfKey(press('-', command), 'darwin')).toBe('out');
        expect(zoomStepOfKey(press('-'), 'darwin')).toBeUndefined();
        expect(zoomStepOfKey(press('-', command), 'win32')).toBeUndefined();
        expect(zoomStepOfKey(press('-', { control: false }), 'win32')).toBeUndefined();
        // AltGr arrives as Ctrl and Alt together, and types characters.
        expect(zoomStepOfKey(press('-', { alt: true }), 'win32')).toBeUndefined();
    });

    it('counts presses only, and leaves the copy of the keypad zero without digits', () => {
        expect(zoomStepOfKey(press('-', { type: 'keyUp' }), 'win32')).toBeUndefined();
        expect(zoomStepOfKey(press('Insert', { code: 'Numpad0' }), 'win32')).toBeUndefined();
        expect(zoomStepOfKey(press('a'), 'win32')).toBeUndefined();
    });
});
