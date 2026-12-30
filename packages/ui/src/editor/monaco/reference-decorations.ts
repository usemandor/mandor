import { editor, KeyCode, type IDisposable } from 'monaco-editor/editor/editor.api.js';

import type { EditorReference, EditorReferences } from '../editor-reference.js';
import { rangeOf } from './model-text.js';

type Found = () => readonly EditorReference[];

/** The name underlined, without its quotes, what is wrong with it over it and its note after them. */
function decorationsOf(
    model: editor.ITextModel,
    { from, to, error, missing, note }: EditorReference,
): editor.IModelDeltaDecoration[] {
    const name: editor.IModelDeltaDecoration = {
        options: {
            // The very mark the editor draws under its own errors, in the colours of its theme.
            className: error === undefined ? null : 'squiggly-error',
            hoverMessage: error === undefined ? null : { value: error },
            inlineClassName: missing === true ? null : 'mandor-reference',
        },
        range: rangeOf(model, from + 1, to - 1),
    };

    if (note === undefined) {
        return [name];
    }

    const after: editor.IModelDeltaDecoration = {
        options: {
            after: {
                // Word wrap breaks written text at its spaces: the note goes down whole.
                content: note.replaceAll(' ', '\u00a0'),
                inlineClassName: 'mandor-reference-note',
                inlineClassNameAffectsLetterSpacing: true,
            },
            showIfCollapsed: true,
        },
        range: rangeOf(model, to, to),
    };

    return [name, after];
}

/** The reference that answers to something whose name holds a position, or nothing. */
function openableAt(
    shown: editor.ICodeEditor,
    found: Found,
    position: ReturnType<editor.ICodeEditor['getPosition']>,
): EditorReference | undefined {
    const model = shown.getModel();

    if (model === null || position === null) {
        return undefined;
    }

    const offset = model.getOffsetAt(position);

    return found().find(
        ({ from, to, missing }) => missing !== true && from < offset && offset < to,
    );
}

/** The name under a press of the main button, on the text itself. */
function pressedAt(
    shown: editor.ICodeEditor,
    found: Found,
    { event, target }: editor.IEditorMouseEvent,
): EditorReference | undefined {
    if (!event.leftButton || target.type !== editor.MouseTargetType.CONTENT_TEXT) {
        return undefined;
    }

    return openableAt(shown, found, target.position);
}

/**
 * A name opens when the button goes down and up on it with nothing selected between: a drag that
 * starts there selects the text. F12 opens the one the caret is in.
 */
function watchOpening(
    shown: editor.ICodeEditor,
    found: Found,
    onOpen: EditorReferences['onOpen'],
): IDisposable[] {
    const held: { name: string | undefined } = { name: undefined };

    return [
        shown.onMouseDown((event) => {
            held.name = pressedAt(shown, found, event)?.name;
        }),
        shown.onMouseUp(({ event, target }) => {
            const reference = openableAt(shown, found, target.position);
            const selected = shown.getSelection()?.isEmpty() === false;
            const pressed = held.name;

            held.name = undefined;

            if (reference === undefined || reference.name !== pressed || selected) {
                return;
            }

            onOpen(reference.name, event.altKey);
        }),
        shown.onKeyDown((event) => {
            const reference = openableAt(shown, found, shown.getPosition());

            if (event.keyCode !== KeyCode.F12 || reference === undefined) {
                return;
            }

            event.preventDefault();
            onOpen(reference.name, event.altKey);
        }),
    ];
}

/** Marks the names a document writes of things kept elsewhere, again as the text is written. */
export function paintReferences(
    shown: editor.ICodeEditor,
    references: EditorReferences,
): IDisposable {
    const painted = shown.createDecorationsCollection();
    const state: { found: readonly EditorReference[] } = { found: [] };
    const paint = (): void => {
        const model = shown.getModel();

        state.found = model === null ? [] : references.referencesOf(model.getValue());
        painted.set(
            model === null ? [] : state.found.flatMap((each) => decorationsOf(model, each)),
        );
    };

    const listeners = [
        shown.onDidChangeModelContent(paint),
        shown.onDidChangeModel(paint),
        ...watchOpening(shown, () => state.found, references.onOpen),
    ];

    paint();

    return {
        dispose: () => {
            listeners.forEach((listener) => {
                listener.dispose();
            });
            painted.clear();
        },
    };
}
