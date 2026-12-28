import { useMessages } from '@mandor/i18n';
import {
    Button,
    CodeEditor,
    Tabs,
    TabsList,
    TabsPanel,
    TabsStrip,
    TabsTab,
    useRemembered,
    type EditorOptions,
} from '@mandor/ui';

import { useDocumented } from './documented-context.js';
import { ResponseHeaders } from '../ResponseHeaders.js';
import type { DocumentedRow } from './documented-responses.js';

const OPTIONS: EditorOptions = { lineNumbers: 'on', readOnly: true, wordWrap: 'on' };

/** The inherited response in sight, read only, and the way to write one here instead. */
export function DocumentedPreview() {
    const { shown } = useDocumented();

    if (shown === undefined) {
        return null;
    }

    return (
        <div
            className="flex min-h-0 flex-1 flex-col border-t border-border-subtle"
            data-part="documented-preview"
        >
            <PreviewSource level={shown.level} row={shown.row} />
            <PreviewSections row={shown.row} />
        </div>
    );
}

function PreviewSource({ level, row }: { level: string; row: DocumentedRow }) {
    const messages = useMessages('requests');
    const { onWriteOwn } = useDocumented();

    return (
        <div className="flex h-section shrink-0 items-center gap-gap-icon-text px-pad-panel text-xs text-text-secondary">
            <span className="min-w-0 flex-1 truncate">
                {messages('requestResponseLent', { name: level })}
            </span>
            <Button
                className="shrink-0 px-0 text-xs"
                onClick={() => {
                    onWriteOwn(row.example);
                }}
                size="sm"
                variant="link"
            >
                {messages('requestResponseChangeHere')}
            </Button>
        </div>
    );
}

function PreviewSections({ row }: { row: DocumentedRow }) {
    const messages = useMessages('requests');
    const [section, setSection] = useRemembered('documented-section', 'schema');

    return (
        <div className="min-h-0 flex-1">
            <Tabs name="documented" onValueChange={setSection} value={section}>
                <TabsStrip>
                    <TabsList label={messages('exampleSections')}>
                        <TabsTab label={messages('exampleSchema')} value="schema" />
                        <TabsTab label={messages('body')} value="body" />
                        <TabsTab
                            count={row.example.headers?.length ?? 0}
                            label={messages('headers')}
                            value="headers"
                        />
                    </TabsList>
                </TabsStrip>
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
