import { useMessages } from '@mandor/i18n';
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

import { LentBar } from '../LentBar.js';
import { ResponseHeaders } from '../ResponseHeaders.js';
import { useDocumented } from './documented-context.js';
import { DocumentedComparisonView } from './DocumentedComparisonView.js';
import type { DocumentedComparison, DocumentedRow } from './documented-responses.js';

const OPTIONS: EditorOptions = { lineNumbers: 'on', readOnly: true, wordWrap: 'on' };

/** The inherited response in sight, read only, and the way to write one here instead. */
export function DocumentedPreview() {
    const { onWriteOwn, shown } = useDocumented();

    if (shown === undefined) {
        return null;
    }

    return (
        <div
            className="flex min-h-0 flex-1 flex-col border-t border-border-subtle"
            data-part="documented-preview"
        >
            <LentBar
                level={shown.level}
                onWriteOwn={() => {
                    onWriteOwn(shown.row.example);
                }}
            />
            <PreviewSections compared={shown.compared} row={shown.row} />
        </div>
    );
}

type PreviewSectionsProps = {
    compared: DocumentedComparison | undefined;
    row: DocumentedRow;
};

/** Before a send there is nothing to set against: the differences are not offered. */
function PreviewSections({ compared, row }: PreviewSectionsProps) {
    const messages = useMessages('requests');
    const [chosen, setSection] = useRemembered('documented-section', 'diff');
    const section = compared === undefined && chosen === 'diff' ? 'schema' : chosen;

    return (
        <div className="min-h-0 flex-1">
            <Tabs name="documented" onValueChange={setSection} value={section}>
                <TabsStrip>
                    <TabsList label={messages('exampleSections')}>
                        <ComparisonTab compared={compared} />
                        <TabsTab label={messages('exampleSchema')} value="schema" />
                        <TabsTab label={messages('body')} value="body" />
                        <TabsTab
                            count={row.example.headers?.length ?? 0}
                            label={messages('headers')}
                            value="headers"
                        />
                    </TabsList>
                </TabsStrip>
                <ComparisonSection compared={compared} />
                <TabsPanel value="schema">
                    <PreviewSchema row={row} />
                </TabsPanel>
                <TabsPanel value="body">
                    <PreviewBody row={row} />
                </TabsPanel>
                <TabsPanel value="headers">
                    <ResponseHeaders
                        headers={(row.example.headers ?? []).map(({ name, value }) => [
                            name,
                            value,
                        ])}
                    />
                </TabsPanel>
            </Tabs>
        </div>
    );
}

function ComparisonTab({ compared }: Pick<PreviewSectionsProps, 'compared'>) {
    const messages = useMessages('requests');

    if (compared === undefined) {
        return null;
    }

    return <TabsTab filled={compared.same} label={messages('exampleDiff')} value="diff" />;
}

function ComparisonSection({ compared }: Pick<PreviewSectionsProps, 'compared'>) {
    if (compared === undefined) {
        return null;
    }

    return (
        <TabsPanel value="diff">
            <DocumentedComparisonView {...compared} />
        </TabsPanel>
    );
}

function PreviewSchema({ row }: { row: DocumentedRow }) {
    const messages = useMessages('requests');
    const { modelKey } = useDocumented();

    if (row.example.schema === undefined) {
        return (
            <p className="p-pad-panel text-sm text-text-secondary">
                {messages('requestResponseNoSchema')}
            </p>
        );
    }

    return (
        <CodeEditor
            labels={{ editor: messages('exampleSchemaEditor') }}
            language="jsonc"
            modelKey={`${modelKey}#schema`}
            options={OPTIONS}
            value={row.example.schema}
        />
    );
}

function PreviewBody({ row }: { row: DocumentedRow }) {
    const messages = useMessages('requests');
    const { modelKey } = useDocumented();

    return (
        <CodeEditor
            labels={{ editor: messages('exampleBody') }}
            language={row.language}
            modelKey={`${modelKey}#body`}
            options={OPTIONS}
            value={row.body}
        />
    );
}
