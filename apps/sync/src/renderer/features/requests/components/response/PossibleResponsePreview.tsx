import { useMessages } from '@mandor/i18n';
import type { ResponseExample } from '@mandor/schema';
import { useCopyText } from '@mandor/shell';
import {
    CodeEditor,
    Tabs,
    TabsList,
    TabsPanel,
    TabsStrip,
    TabsTab,
    useRemembered,
    type EditorOptions,
} from '@mandor/ui';

import { ResponseTable } from '../../../../response/ResponseTable.js';
import { bodyShownOf } from '../../lib/example-body-shown.js';
import { exampleLanguageOf } from '../../lib/example-language.js';

const OPTIONS: EditorOptions = { lineNumbers: 'on', readOnly: true, wordWrap: 'on' };

type PossibleResponsePreviewProps = {
    example: ResponseExample;
    /** Who owns the text of the editors. */
    modelKey: string;
};

/** The response in sight, read only: its body, its headers and its schema when it has one. */
export function PossibleResponsePreview({ example, modelKey }: PossibleResponsePreviewProps) {
    const labels = useMessages('requests');
    const copy = useCopyText();
    const [chosen, setSection] = useRemembered('possible-section', 'body');
    const { schema } = example;
    const section = schema === undefined && chosen === 'schema' ? 'body' : chosen;
    const language = exampleLanguageOf(example.contentType);
    const headers = (example.headers ?? []).map(({ name, value }) => ({
        copy: `${name}: ${value}`,
        name,
        value,
    }));

    return (
        <div className="min-h-0 flex-1" data-part="possible-response-preview">
            <Tabs name="possible" onValueChange={setSection} value={section}>
                <TabsStrip>
                    <TabsList label={labels('exampleSections')}>
                        <TabsTab filled={example.body !== ''} label={labels('body')} value="body" />
                        <TabsTab
                            filled={headers.length > 0}
                            label={labels('headers')}
                            value="headers"
                        />
                        <SchemaTab schema={schema} />
                    </TabsList>
                </TabsStrip>
                <TabsPanel value="body">
                    <CodeEditor
                        labels={{ editor: labels('exampleBody') }}
                        language={language}
                        modelKey={`${modelKey}#body`}
                        options={OPTIONS}
                        value={bodyShownOf(example.body, language)}
                    />
                </TabsPanel>
                <TabsPanel value="headers">
                    <div
                        className="flex h-full min-h-0 min-w-0 flex-col px-pad-panel py-pad-control"
                        data-part="possible-headers"
                    >
                        <ResponseTable label={labels('headers')} onCopy={copy} rows={headers} />
                    </div>
                </TabsPanel>
                <TabsPanel value="schema">
                    <CodeEditor
                        labels={{ editor: labels('exampleSchemaEditor') }}
                        language="jsonc"
                        modelKey={`${modelKey}#schema`}
                        options={OPTIONS}
                        value={schema ?? ''}
                    />
                </TabsPanel>
            </Tabs>
        </div>
    );
}

function SchemaTab({ schema }: Pick<ResponseExample, 'schema'>) {
    const labels = useMessages('requests');

    if (schema === undefined) {
        return null;
    }

    return <TabsTab filled={schema.trim() !== ''} label={labels('exampleSchema')} value="schema" />;
}
