import { useMessages } from '@mandor/i18n';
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

import { LentBar } from '../LentBar.js';
import { ResponseTable } from '../ResponseTable.js';
import { useDocumented } from './documented-context.js';
import { DocumentedComparisonView } from './DocumentedComparisonView.js';
import type { DocumentedAnswer, DocumentedRow } from './documented-responses.js';

const OPTIONS: EditorOptions = { lineNumbers: 'on', readOnly: true, wordWrap: 'on' };

/** The inherited response in sight, read only, and the way to write one here instead. */
export function DocumentedPreview() {
    const { onWriteOwn, shown } = useDocumented();

    if (shown === undefined) {
        return null;
    }

    const writeHere = (): void => {
        onWriteOwn(shown.row.example);
    };

    return (
        <div
            className="flex min-h-0 flex-1 flex-col border-t border-border-subtle"
            data-part="documented-preview"
        >
            <LentBar level={shown.level} onWriteOwn={shown.row.off ? undefined : writeHere} />
            <PreviewSections against={shown.against} row={shown.row} />
        </div>
    );
}

type PreviewSectionsProps = {
    against: DocumentedAnswer | undefined;
    row: DocumentedRow;
};

/** Before a send there is nothing to set against: the differences are not offered. */
function PreviewSections({ against, row }: PreviewSectionsProps) {
    const messages = useMessages('requests');
    const [chosen, setSection] = useRemembered('documented-section', 'diff');
    const section = against === undefined && chosen === 'diff' ? 'schema' : chosen;

    return (
        <div className="min-h-0 flex-1">
            <Tabs name="documented" onValueChange={setSection} value={section}>
                <TabsStrip>
                    <TabsList label={messages('exampleSections')}>
                        <ComparisonTab against={against} />
                        <TabsTab label={messages('exampleSchema')} value="schema" />
                        <TabsTab label={messages('body')} value="body" />
                        <TabsTab
                            count={row.example.headers?.length ?? 0}
                            label={messages('headers')}
                            value="headers"
                        />
                    </TabsList>
                </TabsStrip>
                <ComparisonSection against={against} />
                <TabsPanel value="schema">
                    <PreviewSchema row={row} />
                </TabsPanel>
                <TabsPanel value="body">
                    <PreviewBody row={row} />
                </TabsPanel>
                <TabsPanel value="headers">
                    <PreviewHeaders row={row} />
                </TabsPanel>
            </Tabs>
        </div>
    );
}

function ComparisonTab({ against }: Pick<PreviewSectionsProps, 'against'>) {
    const messages = useMessages('requests');

    if (against === undefined) {
        return null;
    }

    return <TabsTab label={messages('exampleDiff')} value="diff" />;
}

function ComparisonSection({ against }: Pick<PreviewSectionsProps, 'against'>) {
    if (against === undefined) {
        return null;
    }

    return (
        <TabsPanel value="diff">
            <DocumentedComparisonView {...against} />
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

/** The headers declared, each with what it is and the shape asked of its value, when it says. */
function PreviewHeaders({ row }: { row: DocumentedRow }) {
    const messages = useMessages('requests');
    const copy = useCopyText();
    const rows = (row.example.headers ?? []).map((header) => ({
        ...header,
        copy: `${header.name}: ${header.value}`,
    }));

    return (
        <div
            className="flex h-full min-h-0 min-w-0 flex-col px-pad-panel py-pad-control"
            data-part="documented-headers"
        >
            <ResponseTable label={messages('headers')} onCopy={copy} rows={rows} />
        </div>
    );
}
