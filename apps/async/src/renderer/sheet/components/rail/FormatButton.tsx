import { useMessages } from '@mandor/i18n';
import { fireAndForget } from '@mandor/shell';
import { EditorRailButton, type CodeEditorHandle } from '@mandor/ui';
import type { RefObject } from 'react';

type FormatButtonProps = {
    editor: RefObject<CodeEditorHandle | null>;
    off: string | undefined;
};

/** Lays out the text of the open editor, which is the editor's to do. */
export function FormatButton({ editor, off }: FormatButtonProps) {
    const editorWords = useMessages('editor');

    return (
        <EditorRailButton
            icon="format"
            label={editorWords('format')}
            off={off}
            onClick={() => {
                const run = editor.current?.run('format');

                if (run !== undefined) {
                    fireAndForget(run);
                }
            }}
        />
    );
}
