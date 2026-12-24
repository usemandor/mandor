import { useMessages } from '@mandor/i18n';
import { CodeEditor, type EditorLanguage } from '@mandor/ui';

const READING = { lineNumbers: 'off', readOnly: true, wordWrap: 'on' } as const;

type SheetCodeProps = {
    language: EditorLanguage;
    modelKey: string;
    value: string;
};

/** A text of the item, in the colours of the editor and without its furniture. */
export function SheetCode({ language, modelKey, value }: SheetCodeProps) {
    const sheet = useMessages('sheet');

    return (
        <div
            className="h-full overflow-hidden rounded-panel border border-border-subtle px-gap-group py-pad-panel"
            data-part="sheet-code"
        >
            <CodeEditor
                labels={{ editor: sheet('messageEditor') }}
                language={language}
                modelKey={modelKey}
                options={READING}
                value={value}
            />
        </div>
    );
}
