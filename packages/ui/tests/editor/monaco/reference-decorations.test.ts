import { editor, KeyCode, Position, Selection } from 'monaco-editor/editor/editor.api.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { EditorReference } from '../../../src/editor/editor-reference.js';
import '../../../src/editor/monaco/monaco-setup.js';
import { paintReferences } from '../../../src/editor/monaco/reference-decorations.js';

/** `Money` is known and noted; every other quoted capitalised word is missing. */
function referencesOf(text: string): EditorReference[] {
    return [...text.matchAll(/"([A-Z]\w*)"/g)].map((match) => {
        const name = match[1] ?? '';
        const known = name === 'Money';

        return {
            from: match.index,
            name,
            note: known ? 'shop' : 'gone',
            to: match.index + match[0].length,
            error: known ? undefined : `No ${name}`,
            missing: !known,
        };
    });
}

type Listener = (...sent: never[]) => unknown;

const onDisposal: (() => void)[] = [];

/** An editor that keeps what is asked to hear its mouse and keys, so a test can press them. */
function mounted(value: string) {
    const host = document.body.appendChild(document.createElement('div'));
    const model = editor.createModel(value, 'plaintext');
    const shown = editor.create(host, { model });
    const heard = new Map<string, Listener>();

    for (const event of ['onMouseDown', 'onMouseUp', 'onKeyDown'] as const) {
        vi.spyOn(shown, event).mockImplementation((listener: Listener) => {
            heard.set(event, listener);

            return { dispose: () => heard.delete(event) };
        });
    }

    const press = (event: string, sent: unknown) => {
        const listener = heard.get(event);

        if (listener !== undefined) {
            Reflect.apply(listener, undefined, [sent]);
        }
    };

    const onOpen = vi.fn();
    const paint = paintReferences(shown, { onOpen, referencesOf });
    const click = (column: number, held: { altKey?: boolean; leftButton?: boolean } = {}) => {
        const sent = {
            event: { altKey: false, leftButton: true, ...held },
            target: {
                position: new Position(1, column),
                type: editor.MouseTargetType.CONTENT_TEXT,
            },
        };

        press('onMouseDown', sent);
        press('onMouseUp', sent);
    };

    onDisposal.push(() => {
        shown.dispose();
        model.dispose();
        host.remove();
    });

    return { click, model, onOpen, paint, press, shown };
}

function marks(model: editor.ITextModel) {
    return model
        .getAllDecorations()
        .filter((each) => {
            const { after, className, inlineClassName } = each.options;

            return Boolean(after ?? className ?? inlineClassName);
        })
        .map((each) => [
            each.options.className ?? each.options.inlineClassName ?? each.options.after?.content,
            model.getValueInRange(each.range),
        ]);
}

afterEach(() => {
    onDisposal.splice(0).forEach((dispose) => {
        dispose();
    });
});

describe('the names a document writes of things kept elsewhere', () => {
    it('underlines each name, notes it, and marks as an error the one nothing answers to', () => {
        const { model, paint } = mounted('["Money", "Lost"]');

        expect(marks(model)).toHaveLength(4);
        expect(marks(model)).toEqual(
            expect.arrayContaining([
                ['mandor-reference', 'Money'],
                ['shop', ''],
                ['squiggly-error', 'Lost'],
                ['gone', ''],
            ]),
        );

        paint.dispose();

        expect(marks(model)).toEqual([]);
    });

    it('keeps a note of two words on one line where the text wraps', () => {
        const host = document.body.appendChild(document.createElement('div'));
        const model = editor.createModel('"Lost"', 'plaintext');
        const shown = editor.create(host, { model });
        const paint = paintReferences(shown, {
            onOpen: vi.fn(),
            referencesOf: () => [{ from: 0, name: 'Lost', note: 'not there', to: 6 }],
        });

        onDisposal.push(() => {
            paint.dispose();
            shown.dispose();
            model.dispose();
            host.remove();
        });

        expect(marks(model)).toContainEqual(['not\u00a0there', '']);
    });

    it('marks again as the text is written, without writing into it', () => {
        const { model } = mounted('[]');

        model.setValue('["Money"]');

        expect(marks(model)).toContainEqual(['mandor-reference', 'Money']);
        expect(model.getValue()).toBe('["Money"]');
    });

    it('opens the name pressed, beside with Alt, and only one something answers to', () => {
        const { click, onOpen } = mounted('["Money", "Lost"]');

        click(5);
        click(5, { altKey: true });
        click(13);
        click(1);
        click(5, { leftButton: false });

        expect(onOpen.mock.calls).toEqual([
            ['Money', false],
            ['Money', true],
        ]);
    });

    it('opens nothing when a drag over the name selected it', () => {
        const { click, onOpen, shown } = mounted('["Money"]');

        shown.setSelection(new Selection(1, 3, 1, 8));
        click(5);

        expect(onOpen).not.toHaveBeenCalled();
    });

    it('opens the name the caret is in with F12', () => {
        const { onOpen, press, shown } = mounted('["Money"]');
        const key = (keyCode: KeyCode) => {
            press('onKeyDown', { altKey: false, keyCode, preventDefault: () => undefined });
        };

        key(KeyCode.F12);
        shown.setPosition(new Position(1, 5));
        key(KeyCode.Enter);
        key(KeyCode.F12);

        expect(onOpen.mock.calls).toEqual([['Money', false]]);
    });
});
