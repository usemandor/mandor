import { editor, Selection } from 'monaco-editor/editor/editor.api.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../../src/editor/monaco/monaco-setup.js';
import type { EditorLent } from '../../../src/editor/editor-lent.js';
import { followLent } from '../../../src/editor/monaco/follow-lent.js';
import { newLentState, type LentState } from '../../../src/editor/monaco/lent-draw.js';
import { paintLent } from '../../../src/editor/monaco/lent-refs.js';
import { createViewMemory } from '../../../src/lib/view-memory.js';
import { fakeLent, LENT_TEXTS } from '../../support/lent-fake.js';

const ONE_LINE = '{\n  "client": { "$ref": "Client" },\n  "n": 1\n}';

// The editor reads the old `keyCode` of an event, which only a literal can still say.
type Key = { key: string; keyCode: number };

const OPEN_BRACKET: Key = { key: '[', keyCode: 219 };
const CLOSE_BRACKET: Key = { key: ']', keyCode: 221 };

const onDisposal: (() => void)[] = [];

function shownWith(value: string) {
    const host = document.body.appendChild(document.createElement('div'));
    const model = editor.createModel(value, 'jsonc');
    const shown = editor.create(host, {
        dimension: { height: 600, width: 800 },
        folding: false,
        model,
        // The rulers are painted on a canvas jsdom does not have.
        hideCursorInOverviewRuler: true,
        minimap: { enabled: false },
        overviewRulerLanes: 0,
        renderValidationDecorations: 'off',
        scrollbar: { horizontal: 'hidden', vertical: 'hidden' },
    });

    onDisposal.push(() => {
        shown.dispose();
        model.dispose();
        host.remove();
    });

    return { host, model, shown };
}

function mounted(value: string, lent: EditorLent = fakeLent(), state: LentState = newLentState()) {
    const made = shownWith(value);
    const paint = paintLent(made.shown, lent, state);

    onDisposal.unshift(() => {
        paint.dispose();
    });
    made.shown.render(true);

    return { ...made, paint, state };
}

function arrow(host: HTMLElement, label: string): HTMLButtonElement | null {
    return host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
}

function rows(host: HTMLElement): string[] {
    return [...host.querySelectorAll('.mandor-lent-row')].map((row) => row.textContent);
}

function hidden(model: editor.ITextModel): string[] {
    return model
        .getAllDecorations()
        .filter((each) => each.options.inlineClassName === 'mandor-lent-cut')
        .map((each) => model.getValueInRange(each.range));
}

afterEach(() => {
    onDisposal.splice(0).forEach((dispose) => {
        dispose();
    });
    vi.restoreAllMocks();
});

describe('the lent text of an editor', () => {
    it('opens from the arrow of the line and leaves the text as it was', () => {
        const { host, model, shown } = mounted(ONE_LINE);

        arrow(host, 'View Client')?.click();
        shown.render(true);

        expect(rows(host)).toContain('"type": "object",');
        expect(hidden(model)).toEqual([' "$ref": "Client" },']);
        expect(model.getValue()).toBe(ONE_LINE);
        expect(arrow(host, 'Close Client')?.getAttribute('aria-expanded')).toBe('true');
    });

    it('opens a call under a name with spaces, and the two calls of one line together', () => {
        const { host, shown } = mounted(
            '{\n  "first name": { "$ref": "Client" },\n  "a b": [{ "$ref": "Client" }, { "$ref": "Money" }]\n}',
        );

        arrow(host, 'View Client')?.click();
        shown.render(true);

        expect(arrow(host, 'Close Client')).not.toBeNull();

        arrow(host, 'View Client, Money')?.click();
        shown.render(true);

        expect(arrow(host, 'Close Client, Money')).not.toBeNull();
    });

    it('closes again, leaving nothing behind', () => {
        const { host, model, shown } = mounted(ONE_LINE);

        arrow(host, 'View Client')?.click();
        shown.render(true);
        arrow(host, 'Close Client')?.click();
        shown.render(true);

        expect(rows(host)).toEqual([]);
        expect(hidden(model)).toEqual([]);
    });

    it('shows open a document that is one call and nothing else', () => {
        const { host } = mounted('{\n  "$ref": "Money"\n}');

        expect(rows(host)).toEqual(['"type": "number"']);
    });

    it('gives no arrow to a name nothing is kept under, and nothing to a text without calls', () => {
        const missing = mounted('{"a": {"$ref": "Gone"}}');
        const plain = mounted('{"a": 1}');

        expect(missing.host.querySelector('.mandor-lent-arrow')).toBeNull();
        expect(plain.host.querySelector('.mandor-lent-arrows')).toBeNull();
    });

    it('shows the line as written while the caret is on it', () => {
        const { host, model, shown } = mounted(ONE_LINE);

        arrow(host, 'View Client')?.click();
        vi.spyOn(shown, 'hasTextFocus').mockReturnValue(true);
        shown.setSelection(new Selection(2, 1, 2, 1));

        expect(hidden(model)).toEqual([]);

        shown.setSelection(new Selection(3, 1, 3, 1));

        expect(hidden(model)).toHaveLength(1);
    });

    it('opens and closes with the folding keys of the line', () => {
        const { host, shown } = mounted(ONE_LINE);
        const press = (pressed: Key) => {
            const event = new KeyboardEvent('keydown', {
                bubbles: true,
                ctrlKey: true,
                shiftKey: true,
                ...pressed,
            });

            host.querySelector('textarea, .native-edit-context')?.dispatchEvent(event);
            shown.render(true);
        };

        shown.setPosition({ column: 1, lineNumber: 2 });
        press(CLOSE_BRACKET);

        expect(rows(host)).not.toEqual([]);

        press(OPEN_BRACKET);

        expect(rows(host)).toEqual([]);
    });

    it('follows the text as it is written, keeping what was opened', () => {
        const { host, model, shown } = mounted(ONE_LINE);

        arrow(host, 'View Client')?.click();
        model.setValue(`{\n  "title": "t",\n${ONE_LINE.slice(2)}`);
        shown.render(true);

        expect(arrow(host, 'Close Client')).not.toBeNull();
    });

    it('paints again when what is kept changes, and stops hearing once it goes', () => {
        const texts = { ...LENT_TEXTS };
        const heard = new Set<() => void>();
        const lent = fakeLent({
            textOf: (name) => texts[name],
            watch: (changed) => {
                heard.add(changed);

                return () => heard.delete(changed);
            },
        });
        const { host, paint, shown } = mounted('{"$ref": "Money"}', lent);

        texts['Money'] = '{"type": "integer"}';
        heard.forEach((changed) => {
            changed();
        });
        shown.render(true);

        expect(rows(host)).toContain('"type": "integer"');

        paint.dispose();

        expect(heard.size).toBe(0);
        expect(host.querySelector('.mandor-lent-arrows')).toBeNull();
    });
});

describe('the lent text through the changes of an editor', () => {
    it('stays while its document and its source do, and remembers what was open', () => {
        const { host, shown } = shownWith(ONE_LINE);
        const memory = createViewMemory();
        const lent = fakeLent();
        const followed = followLent(shown, memory);

        followed.show(lent, 'a');
        arrow(host, 'View Client')?.click();
        followed.show(lent, 'a');

        expect(arrow(host, 'Close Client')).not.toBeNull();

        followed.show(undefined, 'a');

        expect(arrow(host, 'Close Client')).toBeNull();

        followed.show(fakeLent(), 'a');

        expect(arrow(host, 'Close Client')).not.toBeNull();
        followed.dispose();
    });
});
