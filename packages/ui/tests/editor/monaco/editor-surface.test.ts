import { editor } from 'monaco-editor/editor/editor.api.js';
import { afterEach, describe, expect, it } from 'vitest';

import '../../../src/editor/monaco/monaco-setup.js';
import { editorSurfaceAt } from '../../../src/editor/monaco/editor-surface.js';

let shown: editor.IStandaloneCodeEditor | undefined;
let host: HTMLElement | undefined;

function mounted(value: string, readOnly = false): editor.IStandaloneCodeEditor {
    host = document.body.appendChild(document.createElement('div'));
    shown = editor.create(host, { value, readOnly, language: 'jsonc' });

    return shown;
}

afterEach(() => {
    shown?.getModel()?.dispose();
    shown?.dispose();
    host?.remove();
});

describe('the editor under an element', () => {
    it('answers for what it holds, and says whether it is only read', () => {
        const built = mounted('one', true);

        expect(editorSurfaceAt(built.getDomNode() as Element)?.readOnly).toBe(true);
        expect(editorSurfaceAt(document.body)).toBeNull();
    });

    it('selects the whole document', () => {
        const built = mounted('one\ntwo');

        editorSurfaceAt(built.getDomNode() as Element)?.selectAll();

        expect(built.getModel()?.getValueInRange(built.getSelection() as never)).toBe('one\ntwo');
    });

    it('takes the focus, and leaves the cursor where no text is under the pointer', () => {
        const built = mounted('one');
        const surface = editorSurfaceAt(built.getDomNode() as Element);

        built.setPosition({ lineNumber: 1, column: 3 });
        surface?.focus();
        surface?.moveCaretTo({ x: -100, y: -100 });

        expect(built.hasTextFocus()).toBe(true);
        expect(built.getPosition()?.column).toBe(3);
    });
});
