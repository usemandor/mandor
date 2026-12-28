import {
    CodeEditor,
    type CodeEditorHandle,
    type EditorLanguage,
    type EditorOptions,
} from '@mandor/ui';
import { useMemo, type Ref } from 'react';

const READING: EditorOptions = {
    lineNumbers: 'off',
    margin: 'bare',
    readOnly: true,
    wordWrap: 'on',
};

type SheetCodeProps = {
    label: string;
    language: EditorLanguage;
    modelKey: string;
    onCaretMove?: ((caret: { offset: number; value: string }) => void) | undefined;
    /** With it the text is written; without it, only read. */
    onChange?: ((value: string) => void) | undefined;
    /** What the caller adds to the editor; compared by identity, so it comes out of `useMemo`. */
    options?: EditorOptions | undefined;
    ref?: Ref<CodeEditorHandle> | undefined;
    value: string;
};

/**
 * A text of the item in its box: read in the colours of the editor and without its furniture,
 * written in the same editor with its lines numbered. The editor is one across the two.
 */
export function SheetCode({
    label,
    language,
    modelKey,
    onCaretMove,
    onChange,
    options,
    ref,
    value,
}: SheetCodeProps) {
    const writing = onChange !== undefined;
    const shown = useMemo<EditorOptions>(
        () =>
            writing
                ? { ...options, lineNumbers: 'on', margin: 'narrow', wordWrap: 'on' }
                : { ...options, ...READING },
        [options, writing],
    );

    return (
        <div
            className="h-full overflow-hidden rounded-panel border border-border-subtle px-gap-group py-pad-panel"
            data-focus-frame={writing ? '' : undefined}
            data-part="sheet-code"
        >
            <CodeEditor
                labels={{ editor: label }}
                language={language}
                modelKey={modelKey}
                onCaretMove={onCaretMove}
                onValueChange={onChange}
                options={shown}
                ref={ref}
                value={value}
            />
        </div>
    );
}
