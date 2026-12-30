import { editor } from 'monaco-editor/editor/editor.api.js';
import { afterEach, describe, expect, it } from 'vitest';

import '../../../src/editor/monaco/monaco-setup.js';
import { holdLentTone } from '../../../src/editor/monaco/lent-tone-sheet.js';

function toned(): string | null {
    return document.head.querySelector('style[data-part="lent-tone"]')?.textContent ?? null;
}

const onDisposal: (() => void)[] = [];

/** An editor on screen, which is what writes the sheet of the token colours. */
function showEditor(): void {
    const host = document.body.appendChild(document.createElement('div'));
    const shown = editor.create(host, {
        hideCursorInOverviewRuler: true,
        minimap: { enabled: false },
        overviewRulerLanes: 0,
        scrollbar: { horizontal: 'hidden', vertical: 'hidden' },
    });

    onDisposal.push(() => {
        shown.getModel()?.dispose();
        shown.dispose();
        host.remove();
    });
}

afterEach(() => {
    onDisposal.splice(0).forEach((dispose) => {
        dispose();
    });
});

describe('the sheet that tones lent text', () => {
    it('stands while a block holds it and goes with the last one', () => {
        showEditor();
        const first = holdLentTone();
        const second = holdLentTone();

        expect(toned()).toContain('.mandor-lent-toned .mtk1 { color: rgb(');

        first();
        first();

        expect(toned()).not.toBeNull();

        second();

        expect(toned()).toBeNull();
    });
});
