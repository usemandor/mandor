import { editor } from 'monaco-editor/editor/editor.api.js';
import { describe, expect, it } from 'vitest';

import '../../../src/editor/monaco/monaco-setup.js';
import { selectRange } from '../../../src/editor/monaco/select-range.js';

describe('selecting a stretch of the text', () => {
    it('takes the selection to the lines and columns of its offsets', () => {
        const host = document.body.appendChild(document.createElement('div'));
        const model = editor.createModel('ab\ncdef', 'plaintext');
        const shown = editor.create(host, { model });

        selectRange(shown, model, { from: 4, to: 6 });
        const selected = shown.getSelection();

        expect(selected === null ? '' : model.getValueInRange(selected)).toBe('de');
        shown.dispose();
        model.dispose();
        host.remove();
    });
});
