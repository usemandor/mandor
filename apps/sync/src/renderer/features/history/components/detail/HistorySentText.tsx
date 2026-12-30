import { CodeEditor, type EditorLanguage, type EditorOptions } from '@mandor/ui';

type HistorySentTextProps = {
    label: string;
    language: EditorLanguage;
    modelKey: string;
    text: string;
};

/** A reader: what was sent is not typed in. */
const READING: EditorOptions = { lineNumbers: 'on', readOnly: true, wordWrap: 'on' };

/** A query or variables that were sent, read in the editor of their language. */
export function HistorySentText({ label, language, modelKey, text }: HistorySentTextProps) {
    return (
        <div className="h-full min-h-0 min-w-0" data-part="history-sent-text">
            <CodeEditor
                labels={{ editor: label }}
                language={language}
                modelKey={modelKey}
                options={READING}
                value={text}
            />
        </div>
    );
}
