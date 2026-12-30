import { describe, expect, it } from 'vitest';

import { DEFAULT_SHORTCUTS, shortcutLabel } from '../../src/index.js';

describe('the written form of a shortcut', () => {
    it('spells the modifiers the way the platform reading it does', () => {
        expect(shortcutLabel('$mod+Shift+KeyW', false)).toBe('Ctrl+Shift+W');
        expect(shortcutLabel('$mod+Shift+KeyW', true)).toBe('⌘⇧W');
    });

    it('drops the prefix a key code carries and draws the arrows', () => {
        expect(shortcutLabel('$mod+Digit1', false)).toBe('Ctrl+1');
        expect(shortcutLabel('$mod+Alt+ArrowRight', false)).toBe('Ctrl+Alt+→');
        expect(shortcutLabel('$mod+Backslash', false)).toBe('Ctrl+\\');
        expect(shortcutLabel('$mod+Comma', false)).toBe('Ctrl+,');
        expect(shortcutLabel('$mod+Equal', false)).toBe('Ctrl++');
        expect(shortcutLabel('$mod+Minus', true)).toBe('⌘-');
    });

    /** `Ctrl+Comma` is the name of a code, not of a key anybody presses. */
    it('leaves no shortcut of the app reading the code of a key', () => {
        const words = ['Alt', 'Ctrl', 'Enter', 'PgDn', 'PgUp', 'Shift', 'Tab'];
        const keys = DEFAULT_SHORTCUTS.flatMap(({ combination }) =>
            shortcutLabel(combination, false).split(/[ +]/u),
        );

        expect(keys.filter((key) => key.length > 1 && !words.includes(key))).toEqual([]);
    });

    it('writes each press of a chord apart, in the order they are made', () => {
        expect(shortcutLabel('$mod+KeyK Enter', false)).toBe('Ctrl+K Enter');
        expect(shortcutLabel('$mod+KeyK Enter', true)).toBe('⌘K Enter');
    });
});
