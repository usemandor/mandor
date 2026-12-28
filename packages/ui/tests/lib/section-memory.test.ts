import { editor } from 'monaco-editor/editor/editor.api.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mountEditor, type EditorTarget } from '../../src/editor/monaco/mount-editor.js';
import { sectionMemory } from '../../src/lib/section-memory.js';
import { createViewMemory, type ViewMemory } from '../../src/lib/view-memory.js';

const TARGET: EditorTarget = {
    ariaLabel: 'Payload',
    language: 'jsonc',
    modelKey: 'of-a-section',
    options: { focusOnMount: true },
    value: '{\n    "a": 1\n}',
};

/** An editor mounted over a memory, and the way to take it off the page. */
function mount(memory: ViewMemory) {
    const element = document.body.appendChild(document.createElement('div'));
    const mounted = mountEditor(element, TARGET, vi.fn(), memory);
    const [shown] = editor.getEditors();

    if (shown === undefined) {
        throw new Error('nothing mounted');
    }

    const leave = (): void => {
        mounted.dispose();
        element.remove();
    };

    return { leave, shown };
}

afterEach(() => {
    document.body.replaceChildren();
});

describe('what a section of a tab remembers', () => {
    it('files its keys apart from those of the tab and of the other sections', () => {
        const tab = createViewMemory();

        sectionMemory(tab, 'request:body').write('wrap', true);

        expect(sectionMemory(tab, 'request:body').read('wrap', false)).toBe(true);
        expect(sectionMemory(tab, 'response:body').read('wrap', false)).toBe(false);
        expect(tab.read('wrap', false)).toBe(false);
    });

    it('is leaving when its section is, and when its tab is', () => {
        const tab = createViewMemory();
        const section = sectionMemory(tab, 'request:body');

        section.leave(true);

        expect([section.leaving, section.hidden, tab.leaving]).toEqual([true, true, false]);

        section.arrive();
        tab.leave(false);

        expect([section.leaving, section.hidden]).toEqual([true, false]);
    });

    /** A value a view shows is forgotten with it, unless what takes the view is its section. */
    it('keeps what its views showed while it is away, and only then', async () => {
        const tab = createViewMemory();
        const section = sectionMemory(tab, 'request:body');
        const inner = sectionMemory(section, 'scripts:before');
        const shown = [section, inner].map((memory) => {
            const release = memory.claim('draft');

            memory.write('draft', 'half written');

            return release;
        });

        section.leave(true);
        inner.leave(true);
        shown.forEach((release) => {
            release();
        });
        await Promise.resolve();

        expect([section.read('draft', ''), inner.read('draft', '')]).toEqual([
            'half written',
            'half written',
        ]);

        section.arrive();
        section.claim('draft')();
        await Promise.resolve();

        expect(section.read('draft', '')).toBe('');
    });

    it('puts an editor back where its section left it, without taking the caret', () => {
        const tab = createViewMemory();
        const section = sectionMemory(tab, 'request:body');
        const first = mount(section);

        first.shown.setPosition({ lineNumber: 2, column: 5 });
        section.leave(true);
        first.leave();

        const again = mount(sectionMemory(tab, 'request:body'));

        expect(again.shown.getPosition()).toMatchObject({ lineNumber: 2, column: 5 });
        expect(again.shown.hasTextFocus()).toBe(false);

        again.leave();
        tab.dispose();
    });

    it('lets go of what a closed section held when its tab is closed', () => {
        const tab = createViewMemory();
        const section = sectionMemory(tab, 'request:body');
        const first = mount(section);

        first.shown.executeEdits('test', [
            {
                range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 },
                text: 'x',
            },
        ]);
        section.dispose();
        section.leave(true);
        first.leave();

        expect(editor.getModels()).toHaveLength(1);

        tab.dispose();

        expect(editor.getModels()).toEqual([]);
    });
});
