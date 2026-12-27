import { editor } from 'monaco-editor/editor/editor.api.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { restoreView } from '../../../src/editor/monaco/editor-memory.js';
import {
    mountDiffEditor,
    type DiffTarget,
    type MountedDiffEditor,
} from '../../../src/editor/monaco/mount-diff-editor.js';
import {
    mountEditor,
    type EditorTarget,
    type MountedEditor,
} from '../../../src/editor/monaco/mount-editor.js';
import { createViewMemory, type ViewMemory } from '../../../src/lib/view-memory.js';

const TEXT = '{\n    "a": 1,\n    "b": 2\n}';

const JSONC: EditorTarget = {
    ariaLabel: 'Payload',
    language: 'jsonc',
    modelKey: 'kept',
    options: { focusOnMount: true },
    value: TEXT,
};

const DIFF: DiffTarget = {
    language: 'plaintext',
    modelKey: 'diff:choice',
    modified: 'one\ntwo\n',
    modifiedLabel: 'Mine',
    original: 'one\n2\n',
    originalLabel: 'Incoming',
    readOnly: false,
};

const open: (MountedEditor | MountedDiffEditor)[] = [];
const memories: ViewMemory[] = [];

function memoryOfTab(): ViewMemory {
    const memory = createViewMemory();

    memories.push(memory);

    return memory;
}

function host(): HTMLElement {
    return document.body.appendChild(document.createElement('div'));
}

function mount(memory: ViewMemory, target: EditorTarget = JSONC) {
    const element = host();
    const mounted = mountEditor(element, target, vi.fn(), memory);
    const shown = editor.getEditors().find((each) => element.contains(each.getContainerDomNode()));

    if (shown === undefined) {
        throw new Error('nothing mounted');
    }

    open.push(mounted);

    return { mounted, shown };
}

function mountDiff(memory: ViewMemory, target: DiffTarget = DIFF) {
    const element = host();
    const mounted = mountDiffEditor(element, target, vi.fn(), memory);
    const shown = editor
        .getDiffEditors()
        .find((each) => element.contains(each.getContainerDomNode()));

    if (shown === undefined) {
        throw new Error('nothing mounted');
    }

    open.push(mounted);

    return { mounted, shown: shown.getModifiedEditor() };
}

/** What a tab does when another one comes in front: its editor goes, to be built again later. */
function goAway(memory: ViewMemory, hidden = true): void {
    memory.leave(hidden);
    open.splice(0).forEach((each) => {
        each.dispose();
    });
    document.body.replaceChildren();
    memory.arrive();
}

function write(shown: editor.ICodeEditor, text: string): void {
    shown.executeEdits('test', [
        { range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 }, text },
    ]);
}

afterEach(() => {
    open.splice(0).forEach((each) => {
        each.dispose();
    });
    memories.splice(0).forEach((memory) => {
        memory.dispose();
    });
    document.body.replaceChildren();
});

describe('an editor built again for the tab it was in', () => {
    it('stands where it was left: caret and selection', () => {
        const memory = memoryOfTab();
        const selection = {
            selectionStartLineNumber: 2,
            selectionStartColumn: 5,
            positionLineNumber: 3,
            positionColumn: 8,
        };

        mount(memory).shown.setSelection(selection);
        goAway(memory);

        expect(mount(memory).shown.getSelection()).toMatchObject(selection);
    });

    it('takes back what was typed with the history that typed it', async () => {
        const memory = memoryOfTab();
        const first = mount(memory);

        write(first.shown, 'x');
        goAway(memory);

        const { shown } = mount(memory, { ...JSONC, value: `x${TEXT}` });

        expect(shown.getModel()?.canUndo()).toBe(true);

        await shown.getModel()?.undo();

        expect(shown.getValue()).toBe(TEXT);
    });

    it('lets the written document go when the tab is closed', () => {
        const memory = memoryOfTab();

        write(mount(memory).shown, 'x');
        goAway(memory);

        expect(editor.getModels()).toHaveLength(1);

        memory.dispose();

        expect(editor.getModels()).toEqual([]);
    });

    it('keeps no document nobody wrote in', () => {
        const memory = memoryOfTab();

        mount(memory);
        goAway(memory);

        expect(editor.getModels()).toEqual([]);
    });

    it('keeps no document that is only read, however often it changed', () => {
        const memory = memoryOfTab();
        const read: EditorTarget = { ...JSONC, options: { readOnly: true } };

        mount(memory, read).mounted.setValue('{}');
        goAway(memory);

        expect(editor.getModels()).toEqual([]);
    });

    it('does not take the caret on the way back to its tab', () => {
        const memory = memoryOfTab();

        mount(memory);
        goAway(memory);

        expect(mount(memory).shown.hasTextFocus()).toBe(false);
    });

    it('takes the caret again when its tab never left the front', () => {
        const memory = memoryOfTab();

        mount(memory);
        goAway(memory, false);

        expect(mount(memory).shown.hasTextFocus()).toBe(true);
    });

    it('has nothing to restore for a document it never showed', () => {
        const memory = memoryOfTab();

        expect(restoreView(mount(memory).shown, memory, 'other')).toBe(false);
    });
});

describe('a diff built again for the tab it was in', () => {
    it('keeps the written result, its history and its caret', () => {
        const memory = memoryOfTab();
        const first = mountDiff(memory);

        write(first.shown, 'x');
        first.shown.setPosition({ lineNumber: 2, column: 2 });
        goAway(memory);

        const { shown } = mountDiff(memory, { ...DIFF, modified: 'xone\ntwo\n' });

        expect(shown.getModel()?.canUndo()).toBe(true);
        expect(shown.getPosition()).toMatchObject({ lineNumber: 2, column: 2 });
    });

    it('lets both documents go when nothing was written', () => {
        const memory = memoryOfTab();

        mountDiff(memory, { ...DIFF, readOnly: true });
        goAway(memory);

        expect(editor.getModels()).toEqual([]);
    });
});
