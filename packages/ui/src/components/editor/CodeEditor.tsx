import { useImperativeHandle, useRef, type Ref } from 'react';
import { rangeOfPointer, refSpanIn } from '@mandor/validate';

import type { EditorLanguage } from '../../editor/editor-language.js';
import { isReadOnly, type EditorOptions } from '../../editor/editor-options.js';
import type { EditorView, MountedEditor } from '../../editor/monaco/mount-editor.js';
import type { EditorCommandId } from '../../editor/monaco/run-command.js';
import type { EditorCaret } from '../../editor/monaco/watch-caret.js';
import { useCodeEditor } from '../../hooks/useCodeEditor.js';
import { EditorSkeleton } from './EditorSkeleton.js';

/** What the editor is called. The words belong to whoever mounts it; its menu is Monaco's. */
type CodeEditorLabels = { editor: string };

type CodeEditorProps = {
    labels: CodeEditorLabels;
    language: EditorLanguage;
    /** The document, not the view: two views of one key share its text and its undo. */
    modelKey: string;
    /** Heard each time the person puts the caret somewhere, by mouse or by key. */
    onCaretMove?: ((caret: EditorCaret) => void) | undefined;
    /** Heard on every move of the view, so a second view of the text can follow it. */
    onScroll?: (() => void) | undefined;
    onValueChange?: ((value: string) => void) | undefined;
    options?: EditorOptions | undefined;
    /** The holder's way in, for what it runs from a button of its own. */
    ref?: Ref<CodeEditorHandle> | undefined;
    value: string;
};

/** What a holder runs on its editor from a button of its own. A run never fails; it says `false`. */
export type CodeEditorHandle = {
    /** Where the caret stands in the text, and 0 while there is no view to ask. */
    caret: () => number;
    /** Takes the focus with the caret at an offset; before the editor is built, once it is. */
    placeCaret: (offset: number) => void;
    run: (id: EditorCommandId) => Promise<boolean>;
    /**
     * Selects the name where the text calls a model first — from the field `after` on — with the
     * caret there; before the editor is built, once it is. Says whether the text calls it.
     */
    selectReference: (name: string, after?: string) => boolean;
    /**
     * Selects the value a JSON Pointer names in the text and brings it into view. A pointer that
     * lands nowhere, or a view that is not mounted, leaves everything where it was.
     */
    selectPointer: (pointer: string) => void;
    /** Puts a line at the top of the view. A view that is not mounted stays where it was. */
    showLine: (line: number) => void;
    /** The line the view opens on, and 1 while there is no view to ask. */
    topLine: () => number;
    /** Where the view stands in the text; all of it zero while there is no view to ask. */
    view: () => EditorView;
};

const NO_VIEW: EditorView = {
    height: 0,
    scrollHeight: 0,
    scrollLeft: 0,
    scrollTop: 0,
    scrollWidth: 0,
    width: 0,
};

const NO_OPTIONS: EditorOptions = {};

/**
 * The one editor of the app: JSON with comments, XML, HTML, markdown and the dump of a frame
 * that was never text, written or only read. What a dump reads like is the caller's — `HexView`
 * lays it out — and nobody writes one. A view that is only read tells nobody about its text: the
 * view that writes the document already tells.
 */
export function CodeEditor({
    labels,
    language,
    modelKey,
    onCaretMove,
    onScroll,
    onValueChange,
    options = NO_OPTIONS,
    ref,
    value,
}: CodeEditorProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const readOnly = isReadOnly(language, options);
    /** What a holder asked for before there was an editor to do it in. */
    const arriving = useRef<((mounted: MountedEditor) => void) | null>(null);
    const editor = useCodeEditor({
        containerRef,
        onCaretMove,
        onMounted: (mounted) => {
            arriving.current?.(mounted);
            arriving.current = null;
        },
        onScroll,
        onValueChange: readOnly ? undefined : onValueChange,
        target: { ariaLabel: labels.editor, language, modelKey, options, value },
    });
    const run = (id: EditorCommandId): Promise<boolean> =>
        editor.current?.run(id) ?? Promise.resolve(false);

    /** Runs on the editor there is, or keeps it for the one being built; a new ask replaces it. */
    const whenBuilt = (act: (mounted: MountedEditor) => void) => {
        const mounted = editor.current;

        arriving.current = mounted === null ? act : null;

        if (mounted !== null) {
            act(mounted);
        }
    };

    useImperativeHandle(ref, () => ({
        caret: () => editor.current?.caret() ?? 0,
        placeCaret: (offset: number) => {
            whenBuilt((mounted) => {
                mounted.select({ from: offset, to: offset });
            });
        },
        run,
        selectReference: (name: string, after?: string) => {
            if (refSpanIn(editor.current?.getValue() ?? value, name, after) === undefined) {
                return false;
            }

            whenBuilt((mounted) => {
                const span = refSpanIn(mounted.getValue(), name, after);

                if (span !== undefined) {
                    mounted.select(span);
                }
            });

            return true;
        },
        selectPointer: (pointer: string) => {
            const mounted = editor.current;
            const range =
                mounted === null ? undefined : rangeOfPointer(mounted.getValue(), pointer);

            if (range !== undefined) {
                mounted?.select(range);
            }
        },
        showLine: (line: number) => {
            editor.current?.showLine(line);
        },
        topLine: () => editor.current?.topLine() ?? 1,
        view: () => editor.current?.view() ?? NO_VIEW,
    }));

    return (
        <div
            aria-label={labels.editor}
            className="h-full min-h-0 min-w-0"
            data-ground={options.margin === undefined ? undefined : 'parent'}
            data-language={language}
            dir="ltr"
            data-part="code-editor"
            data-read-only={readOnly}
            ref={containerRef}
            role="group"
        >
            <EditorSkeleton />
        </div>
    );
}
