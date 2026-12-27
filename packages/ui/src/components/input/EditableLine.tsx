import {
    useLayoutEffect,
    useRef,
    type CompositionEvent,
    type FocusEvent,
    type KeyboardEvent,
    type RefObject,
    type SyntheticEvent,
} from 'react';

import { useCaretAtEnd } from '../../hooks/useCaretAtEnd.js';
import { useUndoStep } from '../../hooks/useUndoStep.js';
import { caretOffsetIn, placeCaretAt } from '../../lib/caret-offset.js';
import { insertPlainText } from '../../lib/insert-plain-text.js';
import { isComposing } from '../../lib/is-composing.js';
import { paintSegments, type InputSegment } from '../../lib/paint-segments.js';
import { textAroundSelection, type PasteAround } from '../../lib/text-around-selection.js';
import { withoutTrailingBreaks } from '../../lib/without-trailing-breaks.js';
import { withEditableRef } from './with-editable-ref.js';

export type EditableLineProps = {
    /** The id of the option of a list this line walks while the focus stays in it. */
    activeDescendant?: string | undefined;
    /** The id of the list the line narrows and walks. */
    controls?: string | undefined;
    describedBy?: string | undefined;
    disabled: boolean;
    /** Receives the editable span, so the caller can put the caret in it from outside React. */
    editableRef?: RefObject<HTMLSpanElement | null> | undefined;
    id?: string | undefined;
    invalid: boolean;
    label: string;
    onValueChange: (value: string) => void;
    /** The keys the line receives, after it has handled its own. */
    onKeyDown?: ((event: KeyboardEvent<HTMLSpanElement>) => void) | undefined;
    /** The focus left the line, after what it held was handed over. */
    onLeave?: (() => void) | undefined;
    /** Sees a paste before it lands; `true` means it took the text and nothing is inserted. */
    onPasteText?: ((text: string, around: PasteAround) => boolean) | undefined;
    /** Sees a step back before the field takes it; `true` means the owner took it. */
    onUndo?: (() => boolean) | undefined;
    placeholder?: string | undefined;
    /** `searchbox` for the field that narrows a list; a plain line stays a `textbox`. */
    role?: 'searchbox' | 'textbox' | undefined;
    segments?: readonly InputSegment[] | undefined;
    value: string;
};

/**
 * One line of text that is edited in place, preserving native selection, IME and a clipboard
 * that pastes plain text and nothing else.
 *
 * The line owns its DOM: React renders the span empty and the paint fills it after every
 * render, because a token is a span the caret has to walk through and React cannot rewrite
 * children under a caret without dropping it. The paint reads the caret as a character offset
 * and puts it back where it stood.
 *
 * Once something was typed in the focused field its DOM is the truth: a value the field did not
 * write is an external write arriving mid-typing, and painting it would eat the draft the user
 * holds. With nothing typed there is no draft: the write is shown under the caret, and leaving
 * hands nothing back over it. A composition is the user writing too — the paint waits until it closes. What the owner took and
 * then took back is another matter: the disk refused it, and leaving the line neither sends it
 * again nor keeps it on screen. A paste or a step back the owner took is no draft either: the line
 * wrote nothing, and the value the owner makes of it is shown, with the caret after it, as a paste
 * would leave it.
 */
export function EditableLine({
    activeDescendant,
    controls,
    describedBy,
    disabled,
    editableRef,
    id,
    invalid,
    label,
    onValueChange,
    onKeyDown,
    onLeave,
    onPasteText,
    onUndo,
    placeholder,
    role = 'textbox',
    segments,
    value,
}: EditableLineProps) {
    const editable = useRef<HTMLSpanElement>(null);
    const focusedRef = useRef(false);
    const composingRef = useRef(false);
    /** Something was written here since the line was last left: the draft there is to keep. */
    const typedRef = useRef(false);
    const reportedRef = useRef<string | null>(null);
    const echoedRef = useRef(false);
    const ownerWritesRef = useRef(false);
    const caret = useCaretAtEnd();

    const takesUndoKey = useUndoStep(editable, () => {
        const taken = onUndo?.() === true;

        if (taken) {
            ownerWritesRef.current = true;
        }

        return taken;
    });

    function report(text: string): void {
        typedRef.current = true;
        reportedRef.current = text;
        echoedRef.current = false;
        ownerWritesRef.current = false;
        onValueChange(text);
    }

    function repaint(node: HTMLSpanElement): void {
        const arrived = ownerWritesRef.current && node.textContent !== value;
        const at = focusedRef.current ? caretOffsetIn(node) : null;

        paintSegments(node, segments ?? [{ text: value }]);

        if (at !== null) {
            placeCaretAt(node, arrived ? value.length : at);
        }

        if (arrived) {
            ownerWritesRef.current = false;
        }
    }

    useLayoutEffect(() => {
        const node = editable.current;

        if (value === reportedRef.current) {
            echoedRef.current = true;
        }

        if (node === null || composingRef.current) {
            return;
        }

        const drafting = focusedRef.current && typedRef.current && !ownerWritesRef.current;

        if (drafting && node.textContent !== value) {
            return;
        }

        repaint(node);
    });

    function handOver(node: HTMLSpanElement): void {
        const typed = typedRef.current;
        const takenBack = echoedRef.current && value !== reportedRef.current;

        typedRef.current = false;

        if (!typed || takenBack) {
            paintSegments(node, segments ?? [{ text: value }]);

            return;
        }

        onValueChange(node.textContent);
    }

    function onBlur(event: FocusEvent<HTMLSpanElement>): void {
        focusedRef.current = false;
        ownerWritesRef.current = false;
        caret.onBlur(event);
        // Typing scrolled the line to the caret; a line at rest shows how its text starts.
        event.currentTarget.scrollLeft = 0;
        handOver(event.currentTarget);
        onLeave?.();
    }

    function onInput(event: SyntheticEvent<HTMLSpanElement>): void {
        report(event.currentTarget.textContent);
    }

    function onCompositionStart(): void {
        composingRef.current = true;
    }

    function onCompositionEnd(event: CompositionEvent<HTMLSpanElement>): void {
        composingRef.current = false;
        report(event.currentTarget.textContent);
    }

    function onKeyDownIn(event: KeyboardEvent<HTMLSpanElement>): void {
        event.stopPropagation();

        // The keys of an open composition are the input method's: the owner never sees them.
        if (isComposing(event) || takesUndoKey(event)) {
            return;
        }

        if (event.key === 'Enter') {
            event.preventDefault();
        }

        onKeyDown?.(event);
    }

    return (
        <span
            aria-activedescendant={activeDescendant}
            aria-controls={controls}
            aria-describedby={describedBy}
            aria-disabled={disabled}
            aria-invalid={invalid}
            aria-label={label}
            className="min-w-0 flex-1 whitespace-nowrap"
            contentEditable={disabled ? false : 'plaintext-only'}
            data-part="editable"
            data-placeholder={placeholder}
            id={id}
            onBlur={onBlur}
            onCompositionEnd={onCompositionEnd}
            onCompositionStart={onCompositionStart}
            onFocus={(event) => {
                focusedRef.current = true;
                caret.onFocus(event);
            }}
            onInput={onInput}
            onKeyDown={onKeyDownIn}
            onPaste={(event) => {
                event.preventDefault();

                const text = withoutTrailingBreaks(event.clipboardData.getData('text/plain'));

                if (onPasteText?.(text, textAroundSelection(event.currentTarget)) === true) {
                    ownerWritesRef.current = true;

                    return;
                }

                // An edit the browser made was already reported by its `input` event.
                if (!insertPlainText(event.currentTarget, text)) {
                    report(event.currentTarget.textContent);
                }
            }}
            onPointerDown={caret.onPointerDown}
            ref={withEditableRef(editable, editableRef)}
            role={role}
            suppressContentEditableWarning
            tabIndex={disabled ? -1 : 0}
        />
    );
}
