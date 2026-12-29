import { afterEach, describe, expect, it, vi } from 'vitest';

import { holdFieldFocus } from '../../src/text-menu/hold-field-focus.js';

function setUp() {
    document.body.innerHTML =
        '<div contenteditable="plaintext-only" tabindex="0">abcdef</div>' +
        '<div data-part="context-menu-content" tabindex="0"></div>';

    const field = document.body.querySelector<HTMLElement>('[contenteditable]') ?? document.body;
    const menu = document.body.querySelector<HTMLElement>('[data-part]') ?? document.body;
    const left = vi.fn();
    const back = vi.fn();

    field.addEventListener('blur', left);
    field.addEventListener('focusout', left);
    field.addEventListener('focus', back);

    return { field, menu, left, back };
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('holding the focus of a field while its menu is open', () => {
    it('keeps the field from hearing the focus leave for the menu and return', () => {
        const { field, menu, left, back } = setUp();
        const outside = vi.fn();

        field.focus();
        back.mockClear();
        document.addEventListener('focusin', outside);

        const giveBack = holdFieldFocus();

        menu.focus();
        giveBack();
        document.removeEventListener('focusin', outside);

        expect([left.mock.calls.length, back.mock.calls.length]).toEqual([0, 0]);
        expect(outside).not.toHaveBeenCalledWith(expect.objectContaining({ target: menu }));
        expect(document.activeElement).toBe(field);
    });

    it('gives the selection back with the focus', () => {
        const { field, menu } = setUp();

        field.focus();
        window.getSelection()?.setBaseAndExtent(field, 0, field, field.childNodes.length);

        const giveBack = holdFieldFocus();

        menu.focus();
        window.getSelection()?.removeAllRanges();
        giveBack();

        expect(window.getSelection()?.toString()).toBe('abcdef');
    });

    it('lets the field hear the focus again once it is given back', () => {
        const { field, menu, left } = setUp();

        field.focus();
        holdFieldFocus()();
        menu.focus();

        expect(left).toHaveBeenCalled();
    });
});
