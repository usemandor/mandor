import { editor, Selection } from 'monaco-editor/editor/editor.api.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../../src/editor/monaco/monaco-setup.js';
import { lentPlaces } from '../../../src/editor/lent-places.js';
import { watchFind } from '../../../src/editor/monaco/lent-find.js';
import { writtenOf } from '../../../src/editor/monaco/lent-written.js';
import { lentCalls } from '../../support/lent-fake.js';

const TEXT = '{\n  "a": { "$ref": "Money" },\n  "b": 1\n}';

const onDisposal: (() => void)[] = [];

function shownEditor() {
    const host = document.body.appendChild(document.createElement('div'));
    const model = editor.createModel(TEXT, 'jsonc');
    const shown = editor.create(host, {
        model,
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: true,
    });

    onDisposal.push(() => {
        shown.dispose();
        model.dispose();
        host.remove();
    });

    return shown;
}

afterEach(() => {
    onDisposal.splice(0).forEach((dispose) => {
        dispose();
    });
});

describe('the split lines that show as written', () => {
    const places = lentPlaces(TEXT, lentCalls(TEXT), 2);
    const closed = { dispose: vi.fn(), open: () => false };

    it('are those a selection touches while the editor holds the focus', () => {
        const shown = shownEditor();

        shown.setSelection(new Selection(1, 1, 3, 1));

        expect(writtenOf(shown, places, closed).size).toBe(0);

        vi.spyOn(shown, 'hasTextFocus').mockReturnValue(true);

        expect([...writtenOf(shown, places, closed)]).toEqual(places);
    });

    it('are all of them while the box of find is up', () => {
        expect(writtenOf(shownEditor(), places, { ...closed, open: () => true }).size).toBe(1);
    });
});

describe('the box of find', () => {
    // The real box paints its matches on the rulers, on a canvas jsdom does not have.
    it('is heard when it comes up and when it goes, and not once let go', () => {
        const shown = shownEditor();
        const heard = new Set<() => void>();
        const state = {
            isRevealed: false,
            onFindReplaceStateChange: (listener: () => void) => {
                heard.add(listener);

                return { dispose: () => heard.delete(listener) };
            },
        };
        const changed = vi.fn();

        vi.spyOn(shown, 'getContribution').mockReturnValue(
            Object.assign({ dispose: vi.fn() }, { getState: () => state }),
        );
        const find = watchFind(shown, changed);

        state.isRevealed = true;
        heard.forEach((listener) => {
            listener();
        });

        expect(find.open()).toBe(true);
        expect(changed).toHaveBeenCalledOnce();

        find.dispose();

        expect(heard.size).toBe(0);
    });

    it('is looked for in the editor itself, where it is registered', () => {
        expect(watchFind(shownEditor(), vi.fn()).open()).toBe(false);
    });
});
