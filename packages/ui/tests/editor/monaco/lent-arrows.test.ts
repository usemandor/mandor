import { editor } from 'monaco-editor/editor/editor.api.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../../src/editor/monaco/monaco-setup.js';
import { createLentArrows } from '../../../src/editor/monaco/lent-arrows.js';
import { fakeLent } from '../../support/lent-fake.js';

const onDisposal: (() => void)[] = [];

function arrows() {
    const host = document.body.appendChild(document.createElement('div'));
    const model = editor.createModel('{}', 'jsonc');
    const shown = editor.create(host, { model });
    const onToggle = vi.fn();
    const made = createLentArrows(shown, fakeLent().labels, onToggle);

    onDisposal.push(() => {
        made.dispose();
        shown.dispose();
        model.dispose();
        host.remove();
    });

    return { host, made, onToggle };
}

afterEach(() => {
    onDisposal.splice(0).forEach((dispose) => {
        dispose();
    });
});

describe('the arrows of the calls', () => {
    it('say what they do and whether it is open, and hand back the one pressed', () => {
        const { host, made, onToggle } = arrows();
        const arrow = { key: 'a', name: 'Money', open: false, top: () => 18 };

        made.set([arrow]);
        const button = host.querySelector<HTMLButtonElement>('button[aria-label="View Money"]');

        button?.click();

        expect(button?.getAttribute('aria-expanded')).toBe('false');
        expect(onToggle).toHaveBeenCalledWith(arrow);

        made.set([{ ...arrow, open: true }]);

        expect(button?.getAttribute('aria-label')).toBe('Close Money');
    });

    it('leave the caret where it is when pressed', () => {
        const { host, made } = arrows();

        made.set([{ key: 'a', name: 'Money', open: false, top: () => 0 }]);
        const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });

        host.querySelector('.mandor-lent-arrow')?.dispatchEvent(press);

        expect(press.defaultPrevented).toBe(true);
    });

    it('are there only for a line in view', () => {
        const { host, made } = arrows();
        const at: { top: number | null } = { top: 0 };

        made.set([{ key: 'a', name: 'Money', open: false, top: () => at.top }]);
        at.top = null;
        made.place();

        expect(host.querySelector('.mandor-lent-arrow')).toBeNull();
    });
});
